// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ZkrynSealVerifier} from "./ZkrynSealVerifier.sol";
import {ZkrynPoseidon1} from "./ZkrynPoseidon1.sol";

/// @title ZkrynGateBook
/// @notice Entry rules for trading groups and the seals that meet them.
///         A group admin (any wallet) writes a RULE: asset, minimum units, the issuer key whose records count, and how old a
///         record may be. A trader proves "my position on that asset was at least the minimum at time T" with a Groth16 proof
///         (circuits/zkryn_threshold.circom). submitProof() checks the proof against the rule on chain and records a SEAL:
///         rule, account, account hash, record time and nullifier. The amount is never an argument, never stored, never logged.
/// @dev    No funds, no owner, no fee, no upgrade. Each rule has its own admin, who can only close the rule or hand it over;
///         nobody can delete or edit a seal. The account binding is msg.sender: the contract computes Poseidon(msg.sender)
///         itself and feeds it to the verifier as the accountHash signal, so a proof made for one account cannot be recorded
///         by another.
contract ZkrynGateBook {
    // ---------------------------------------------------------------- reasons (bitmask, mirrored in src/lib/chain/reasons.ts)
    uint256 public constant R_NO_RULE = 1 << 0; // rule id does not exist
    uint256 public constant R_CLOSED = 1 << 1; // the admin closed the rule
    uint256 public constant R_BEFORE_WINDOW = 1 << 2; // record time is before the rule's window
    uint256 public constant R_AFTER_WINDOW = 1 << 3; // record time is after the rule's window
    uint256 public constant R_FUTURE = 1 << 4; // record time is more than MAX_CLOCK_SKEW ahead of the chain
    uint256 public constant R_STALE = 1 << 5; // record is older than the rule's maxAge
    uint256 public constant R_NULLIFIER_USED = 1 << 6; // this signed record was already used for this rule
    uint256 public constant R_BAD_PROOF = 1 << 7; // the Groth16 proof does not verify for these public signals
    uint256 public constant R_BAD_SIGNAL = 1 << 8; // nullifier or record time outside the field / circuit range

    // ------------------------------------------------------------------------------------------------ rule-creation errors
    error BadAsset();
    error BadThreshold();
    error BadIssuer();
    error BadWindow();
    error BadMaxAge();
    error LabelTooLong();
    error NotAdmin();
    error NoRule();
    error AlreadyClosed();
    error BadAdmin();
    error Refused(uint256 reasons);

    uint256 public constant SNARK_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    uint256 public constant MAX_CLOCK_SKEW = 300; // a record may be stamped up to 5 minutes ahead of the chain clock
    uint32 public constant MIN_MAX_AGE = 60;
    uint32 public constant MAX_MAX_AGE = 365 days;
    uint256 public constant MAX_LABEL = 80;

    struct Rule {
        address admin;
        uint64 threshold; // minimum units, >= 1
        uint40 notBefore; // earliest accepted record time (unix seconds)
        uint40 notAfter; // latest accepted record time
        uint32 maxAge; // a record must be at most this old (seconds) when the seal is recorded
        bool closed;
        address asset; // the asset's token contract on Robinhood Chain
        uint64 createdBlock; // Robinhood Chain block (ArbSys), not the parent chain's
        uint256 issuerAx; // issuer EdDSA public key (Baby Jubjub point)
        uint256 issuerAy;
    }

    struct Seal {
        uint64 ruleId;
        address account;
        uint40 recordTime; // the time the issuer's record speaks for
        uint40 sealedAt; // block timestamp of submitProof
        uint64 chainBlock;
        uint256 accountHash;
        uint256 nullifier;
    }

    ZkrynSealVerifier public immutable verifier;

    Rule[] internal _rules; // rule id = index + 1
    Seal[] internal _seals; // seal id = index + 1
    mapping(uint256 => bool) public nullifierUsed;
    mapping(uint256 => mapping(address => uint256)) public latestSeal; // ruleId => account => seal id (0 = none)
    mapping(uint256 => uint256) public sealCountOf; // ruleId => seals

    event RuleCreated(
        uint256 indexed ruleId,
        address indexed admin,
        address indexed asset,
        uint64 threshold,
        uint256 issuerAx,
        uint256 issuerAy,
        uint40 notBefore,
        uint40 notAfter,
        uint32 maxAge,
        string label
    );
    event RuleClosed(uint256 indexed ruleId, address indexed admin);
    event RuleHandedOver(uint256 indexed ruleId, address indexed from, address indexed to);
    event Sealed(
        uint256 indexed sealId,
        uint256 indexed ruleId,
        address indexed account,
        uint256 accountHash,
        uint256 nullifier,
        uint40 recordTime,
        uint64 chainBlock
    );

    constructor(ZkrynSealVerifier verifier_) {
        verifier = verifier_;
    }

    // ------------------------------------------------------------------------------------------------------------- rules

    /// @notice Creates an entry rule. The caller becomes its admin.
    function createRule(
        address asset,
        uint64 threshold,
        uint256 issuerAx,
        uint256 issuerAy,
        uint40 notBefore,
        uint40 notAfter,
        uint32 maxAge,
        string calldata label
    ) external returns (uint256 ruleId) {
        if (asset == address(0)) revert BadAsset();
        if (threshold == 0) revert BadThreshold();
        // A Baby Jubjub point inside the field, not the identity (0, 1).
        if (issuerAx == 0 || !onBabyJubjub(issuerAx, issuerAy)) revert BadIssuer();
        if (notAfter <= notBefore || notAfter <= block.timestamp) revert BadWindow();
        if (maxAge < MIN_MAX_AGE || maxAge > MAX_MAX_AGE) revert BadMaxAge();
        if (bytes(label).length > MAX_LABEL) revert LabelTooLong();

        _rules.push(
            Rule({
                admin: msg.sender,
                threshold: threshold,
                notBefore: notBefore,
                notAfter: notAfter,
                maxAge: maxAge,
                closed: false,
                asset: asset,
                createdBlock: chainBlock(),
                issuerAx: issuerAx,
                issuerAy: issuerAy
            })
        );
        ruleId = _rules.length;
        emit RuleCreated(ruleId, msg.sender, asset, threshold, issuerAx, issuerAy, notBefore, notAfter, maxAge, label);
    }

    /// @notice Stops new seals for a rule. Seals already recorded stay.
    function closeRule(uint256 ruleId) external {
        Rule storage r = _rule(ruleId);
        if (msg.sender != r.admin) revert NotAdmin();
        if (r.closed) revert AlreadyClosed();
        r.closed = true;
        emit RuleClosed(ruleId, msg.sender);
    }

    /// @notice Hands the rule's admin role to another wallet (e.g. a group's multisig).
    function handOver(uint256 ruleId, address to) external {
        Rule storage r = _rule(ruleId);
        if (msg.sender != r.admin) revert NotAdmin();
        if (to == address(0) || to == r.admin) revert BadAdmin();
        r.admin = to;
        emit RuleHandedOver(ruleId, msg.sender, to);
    }

    // ------------------------------------------------------------------------------------------------------------- seals

    /// @notice Every reason submitProof would refuse, as a bitmask (0 = it would pass). Lets a wallet see refusals before
    ///         signing: a reverted transaction leaves no log.
    function checkSubmit(
        uint256 ruleId,
        address account,
        uint256[2] calldata pA,
        uint256[2][2] calldata pB,
        uint256[2] calldata pC,
        uint40 recordTime,
        uint256 nullifier
    ) public view returns (uint256 reasons) {
        if (ruleId == 0 || ruleId > _rules.length) return R_NO_RULE;
        Rule storage r = _rules[ruleId - 1];
        if (r.closed) reasons |= R_CLOSED;
        if (recordTime < r.notBefore) reasons |= R_BEFORE_WINDOW;
        if (recordTime > r.notAfter) reasons |= R_AFTER_WINDOW;
        if (uint256(recordTime) > block.timestamp + MAX_CLOCK_SKEW) reasons |= R_FUTURE;
        else if (block.timestamp > recordTime && block.timestamp - recordTime > r.maxAge) reasons |= R_STALE;
        if (nullifier >= SNARK_FIELD || recordTime == 0) {
            return reasons | R_BAD_SIGNAL; // the verifier would refuse the signal anyway; skip the pairing
        }
        if (nullifierUsed[nullifier]) reasons |= R_NULLIFIER_USED;
        if (!verifier.verifyProof(pA, pB, pC, _signals(r, ruleId, account, recordTime, nullifier))) reasons |= R_BAD_PROOF;
    }

    /// @notice Records a seal for msg.sender if the proof meets the rule. Reverts with Refused(reasons) otherwise.
    function submitProof(
        uint256 ruleId,
        uint256[2] calldata pA,
        uint256[2][2] calldata pB,
        uint256[2] calldata pC,
        uint40 recordTime,
        uint256 nullifier
    ) external returns (uint256 sealId) {
        uint256 reasons = checkSubmit(ruleId, msg.sender, pA, pB, pC, recordTime, nullifier);
        if (reasons != 0) revert Refused(reasons);

        nullifierUsed[nullifier] = true;
        uint256 aHash = ZkrynPoseidon1.hash(uint256(uint160(msg.sender)));
        uint64 blk = chainBlock();
        _seals.push(
            Seal({
                ruleId: uint64(ruleId),
                account: msg.sender,
                recordTime: recordTime,
                sealedAt: uint40(block.timestamp),
                chainBlock: blk,
                accountHash: aHash,
                nullifier: nullifier
            })
        );
        sealId = _seals.length;
        latestSeal[ruleId][msg.sender] = sealId;
        sealCountOf[ruleId] += 1;
        emit Sealed(sealId, ruleId, msg.sender, aHash, nullifier, recordTime, blk);
    }

    // ------------------------------------------------------------------------------------------------------------- views

    function ruleCount() external view returns (uint256) {
        return _rules.length;
    }

    function sealCount() external view returns (uint256) {
        return _seals.length;
    }

    function getRule(uint256 ruleId) external view returns (Rule memory) {
        return _rule(ruleId);
    }

    function getSeal(uint256 sealId) external view returns (Seal memory) {
        if (sealId == 0 || sealId > _seals.length) revert NoRule();
        return _seals[sealId - 1];
    }

    /// @notice Does `account` hold a seal for `ruleId` whose record is still inside the rule's maxAge now?
    /// @return current true if the latest seal's record time + maxAge >= now
    /// @return sealId the latest seal (0 = none)
    /// @return recordTime the time that seal's record speaks for
    function standing(uint256 ruleId, address account) external view returns (bool current, uint256 sealId, uint40 recordTime) {
        Rule storage r = _rule(ruleId);
        sealId = latestSeal[ruleId][account];
        if (sealId == 0) return (false, 0, 0);
        recordTime = _seals[sealId - 1].recordTime;
        current = uint256(recordTime) + r.maxAge >= block.timestamp;
    }

    /// @notice Poseidon(account) as the circuit computes it. Lets the site and tests check the binding.
    function accountHashOf(address account) external pure returns (uint256) {
        return ZkrynPoseidon1.hash(uint256(uint160(account)));
    }

    /// @notice True when (x, y) is on Baby Jubjub: 168700·x² + y² = 1 + 168696·x²·y² (mod the SNARK field).
    function onBabyJubjub(uint256 x, uint256 y) public pure returns (bool) {
        uint256 p = SNARK_FIELD;
        if (x >= p || y >= p) return false;
        uint256 x2 = mulmod(x, x, p);
        uint256 y2 = mulmod(y, y, p);
        uint256 lhs = addmod(mulmod(168700, x2, p), y2, p);
        uint256 rhs = addmod(1, mulmod(168696, mulmod(x2, y2, p), p), p);
        return lhs == rhs;
    }

    /// @notice Robinhood Chain block number. block.number on an Arbitrum chain is the parent chain's number.
    function chainBlock() public view returns (uint64) {
        // ArbSys.arbBlockNumber(); on chains without the precompile the call returns no data and block.number is used.
        (bool ok, bytes memory ret) = address(100).staticcall{gas: 30_000}(abi.encodeWithSelector(0xa3b1b31d));
        if (ok && ret.length == 32) return uint64(abi.decode(ret, (uint256)));
        return uint64(block.number);
    }

    // ------------------------------------------------------------------------------------------------------------- internal

    function _rule(uint256 ruleId) internal view returns (Rule storage) {
        if (ruleId == 0 || ruleId > _rules.length) revert NoRule();
        return _rules[ruleId - 1];
    }

    /// Public signals in the circuit's order: accountHash, nullifier, asset, threshold, timestamp, issuerAx, issuerAy, ruleId.
    function _signals(Rule storage r, uint256 ruleId, address account, uint40 recordTime, uint256 nullifier)
        internal
        view
        returns (uint256[8] memory s)
    {
        s[0] = ZkrynPoseidon1.hash(uint256(uint160(account)));
        s[1] = nullifier;
        s[2] = uint256(uint160(r.asset));
        s[3] = r.threshold;
        s[4] = recordTime;
        s[5] = r.issuerAx;
        s[6] = r.issuerAy;
        s[7] = ruleId;
    }
}
