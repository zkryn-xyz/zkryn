// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ZkrynGateBook} from "../src/ZkrynGateBook.sol";
import {ZkrynSealVerifier} from "../src/ZkrynSealVerifier.sol";
import {ZkrynPoseidon1} from "../src/ZkrynPoseidon1.sol";
import {ZkrynFixtures as F} from "./ZkrynFixtures.sol";

contract ZkrynGateBookTest is Test {
    ZkrynSealVerifier verifier;
    ZkrynGateBook book;
    address admin = address(0xAD);

    function setUp() public {
        vm.warp(F.T + 60);
        verifier = new ZkrynSealVerifier();
        book = new ZkrynGateBook(verifier);
        vm.startPrank(admin);
        book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "TSLA desk: 100 units");
        book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "second group");
        book.createRule(F.TSLA, 400, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "400 units");
        vm.stopPrank();
    }

    function _submit(address who, uint256 ruleId, F.Proof memory p) internal returns (uint256) {
        vm.prank(who);
        return book.submitProof(ruleId, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]);
    }

    function _check(address who, uint256 ruleId, F.Proof memory p) internal view returns (uint256) {
        return book.checkSubmit(ruleId, who, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]);
    }

    // ------------------------------------------------------------------------------------------ parity with the circuit

    function test_poseidonMatchesCircuit() public view {
        // signals[0] is Poseidon(account) as computed inside the circuit (poseidon-lite / circomlib).
        assertEq(ZkrynPoseidon1.hash(uint256(uint160(F.ALICE))), F.P1().signals[0]);
        assertEq(ZkrynPoseidon1.hash(uint256(uint160(F.BOB))), F.P2().signals[0]);
        assertEq(book.accountHashOf(F.ALICE), F.P1().signals[0]);
    }

    function test_verifierAcceptsFixture() public view {
        F.Proof memory p = F.P1();
        assertTrue(verifier.verifyProof(p.a, p.b, p.c, p.signals));
    }

    function test_testIssuerKeyIsOnCurve() public view {
        assertTrue(book.onBabyJubjub(F.ISSUER_AX, F.ISSUER_AY));
        assertFalse(book.onBabyJubjub(F.ISSUER_AX, F.ISSUER_AY + 1));
    }

    // ------------------------------------------------------------------------------------------------- happy paths

    function test_sealRecordsNoAmount() public {
        F.Proof memory p = F.P1();
        assertEq(_check(F.ALICE, 1, p), 0);
        vm.expectEmit(true, true, true, true);
        emit ZkrynGateBook.Sealed(1, 1, F.ALICE, p.signals[0], p.signals[1], uint40(F.T), uint64(block.number));
        uint256 id = _submit(F.ALICE, 1, p);
        assertEq(id, 1);
        ZkrynGateBook.Seal memory s = book.getSeal(1);
        assertEq(s.account, F.ALICE);
        assertEq(s.recordTime, F.T);
        assertEq(s.accountHash, p.signals[0]);
        assertTrue(book.nullifierUsed(p.signals[1]));
        (bool current, uint256 sid, uint40 rt) = book.standing(1, F.ALICE);
        assertTrue(current);
        assertEq(sid, 1);
        assertEq(rt, F.T);
        assertEq(book.sealCountOf(1), 1);
    }

    function test_exactThresholdPasses() public {
        _submit(F.BOB, 1, F.P2());
        assertEq(book.sealCount(), 1);
    }

    function test_sameRecordOtherRuleHasOtherNullifier() public {
        _submit(F.ALICE, 1, F.P1());
        _submit(F.ALICE, 2, F.P3());
        assertTrue(F.P1().signals[1] != F.P3().signals[1]);
        assertEq(book.sealCount(), 2);
    }

    function test_newerRecordUpdatesStanding() public {
        _submit(F.ALICE, 1, F.P1());
        vm.warp(F.T + 3700);
        _submit(F.ALICE, 1, F.P4());
        (, uint256 sid, uint40 rt) = book.standing(1, F.ALICE);
        assertEq(sid, 2);
        assertEq(rt, F.T + 3600);
    }

    function test_standingExpiresWithMaxAge() public {
        _submit(F.ALICE, 1, F.P1());
        vm.warp(F.T + 7 days + 1);
        (bool current,,) = book.standing(1, F.ALICE);
        assertFalse(current);
    }

    // --------------------------------------------------------------------------------------------- hostile cases

    function test_replayRefused() public {
        _submit(F.ALICE, 1, F.P1());
        F.Proof memory p = F.P1();
        uint256 used = book.R_NULLIFIER_USED();
        assertEq(_check(F.ALICE, 1, p), used);
        vm.expectRevert(abi.encodeWithSelector(ZkrynGateBook.Refused.selector, used));
        vm.prank(F.ALICE);
        book.submitProof(1, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]);
    }

    function test_otherAccountCannotUseProof() public {
        // Bob replays Alice's proof: the contract binds the accountHash to msg.sender, so the pairing check fails.
        assertEq(_check(F.BOB, 1, F.P1()), book.R_BAD_PROOF());
        vm.expectRevert(abi.encodeWithSelector(ZkrynGateBook.Refused.selector, book.R_BAD_PROOF()));
        _submit(F.BOB, 1, F.P1());
    }

    function test_proofForRuleOneFailsOnRuleTwo() public {
        // Same issuer, asset and threshold, but ruleId is a public signal.
        assertEq(_check(F.ALICE, 2, F.P1()), book.R_BAD_PROOF());
    }

    function test_higherThresholdRuleRefusesLowerProof() public {
        assertEq(_check(F.ALICE, 3, F.P1()) & book.R_BAD_PROOF(), book.R_BAD_PROOF());
    }

    function test_rogueIssuerRefused() public {
        // P5 is a valid proof, but for a record signed by a key that is not the rule's issuer.
        F.Proof memory p = F.P5();
        uint256[8] memory s = p.signals;
        assertTrue(verifier.verifyProof(p.a, p.b, p.c, s), "valid for its own issuer");
        assertEq(_check(F.ALICE, 1, p), book.R_BAD_PROOF());
    }

    function test_tamperedRecordTimeRefused() public {
        F.Proof memory p = F.P1();
        uint256 bad = book.R_BAD_PROOF();
        vm.expectRevert(abi.encodeWithSelector(ZkrynGateBook.Refused.selector, bad));
        vm.prank(F.ALICE);
        book.submitProof(1, p.a, p.b, p.c, uint40(F.T + 1), p.signals[1]);
    }

    function test_staleRecordRefused() public {
        vm.warp(F.T + 7 days + 1);
        assertEq(_check(F.ALICE, 1, F.P1()), book.R_STALE());
    }

    function test_futureRecordRefused() public {
        vm.warp(F.T - 301);
        assertEq(_check(F.ALICE, 1, F.P1()) & book.R_FUTURE(), book.R_FUTURE());
    }

    function test_windowRefused() public {
        vm.prank(admin);
        uint256 id = book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T + 1), uint40(F.T + 9 days), 7 days, "later");
        // Window starts after the record. (Proof is for rule 1, so the pairing fails too.)
        assertEq(_check(F.ALICE, id, F.P1()) & book.R_BEFORE_WINDOW(), book.R_BEFORE_WINDOW());
    }

    function test_closedRuleRefusesButKeepsSeals() public {
        _submit(F.ALICE, 1, F.P1());
        vm.prank(admin);
        book.closeRule(1);
        assertEq(_check(F.BOB, 1, F.P2()), book.R_CLOSED());
        assertEq(book.sealCount(), 1);
        (, uint256 sid,) = book.standing(1, F.ALICE);
        assertEq(sid, 1);
    }

    function test_onlyAdminCloses() public {
        vm.prank(F.ALICE);
        vm.expectRevert(ZkrynGateBook.NotAdmin.selector);
        book.closeRule(1);
        vm.prank(admin);
        book.closeRule(1);
        vm.prank(admin);
        vm.expectRevert(ZkrynGateBook.AlreadyClosed.selector);
        book.closeRule(1);
    }

    function test_handOver() public {
        vm.prank(admin);
        book.handOver(1, F.BOB);
        vm.prank(admin);
        vm.expectRevert(ZkrynGateBook.NotAdmin.selector);
        book.closeRule(1);
        vm.prank(F.BOB);
        book.closeRule(1);
        vm.prank(F.BOB);
        vm.expectRevert(ZkrynGateBook.NotAdmin.selector);
        book.handOver(2, F.ALICE);
    }

    function test_noRule() public {
        assertEq(_check(F.ALICE, 0, F.P1()), book.R_NO_RULE());
        assertEq(_check(F.ALICE, 99, F.P1()), book.R_NO_RULE());
        vm.expectRevert(ZkrynGateBook.NoRule.selector);
        book.getRule(99);
    }

    function test_badSignalSkipsPairing() public {
        F.Proof memory p = F.P1();
        uint256 field = book.SNARK_FIELD();
        uint256 badSignal = book.R_BAD_SIGNAL();
        assertEq(book.checkSubmit(1, F.ALICE, p.a, p.b, p.c, uint40(p.signals[4]), field), badSignal);
        // nullifier + field: same value mod r, must not slip past the replay map
        assertEq(book.checkSubmit(1, F.ALICE, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1] + field), badSignal);
    }

    function test_createRuleValidation() public {
        vm.expectRevert(ZkrynGateBook.BadAsset.selector);
        book.createRule(address(0), 1, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp + 1), 60, "");
        vm.expectRevert(ZkrynGateBook.BadThreshold.selector);
        book.createRule(F.TSLA, 0, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp + 1), 60, "");
        vm.expectRevert(ZkrynGateBook.BadIssuer.selector);
        book.createRule(F.TSLA, 1, 0, 1, 0, uint40(block.timestamp + 1), 60, "");
        vm.expectRevert(ZkrynGateBook.BadIssuer.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY + 1, 0, uint40(block.timestamp + 1), 60, "");
        vm.expectRevert(ZkrynGateBook.BadWindow.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY, 10, 10, 60, "");
        vm.expectRevert(ZkrynGateBook.BadWindow.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp), 60, "");
        vm.expectRevert(ZkrynGateBook.BadMaxAge.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp + 1), 59, "");
        vm.expectRevert(ZkrynGateBook.BadMaxAge.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp + 1), 365 days + 1, "");
        vm.expectRevert(ZkrynGateBook.LabelTooLong.selector);
        book.createRule(F.TSLA, 1, F.ISSUER_AX, F.ISSUER_AY, 0, uint40(block.timestamp + 1), 60, string(new bytes(81)));
    }

    function test_noValueAccepted() public {
        // Not payable anywhere: a call with value reverts.
        F.Proof memory p = F.P1();
        vm.deal(F.ALICE, 1 ether);
        vm.prank(F.ALICE);
        (bool ok,) = address(book).call{value: 1}(
            abi.encodeCall(book.submitProof, (1, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]))
        );
        assertFalse(ok);
        assertEq(address(book).balance, 0);
    }

    // ------------------------------------------------------------------------------------------------------ fuzz

    function testFuzz_mutatedProofNeverSeals(uint8 which, uint256 delta) public {
        delta = bound(delta, 1, type(uint128).max);
        F.Proof memory p = F.P1();
        uint256 q = 21888242871839275222246405745257275088696311157297823662689037894645226208583;
        uint8 w = which % 8;
        if (w == 0) p.a[0] = addmod(p.a[0], delta, q);
        else if (w == 1) p.a[1] = addmod(p.a[1], delta, q);
        else if (w == 2) p.b[0][0] = addmod(p.b[0][0], delta, q);
        else if (w == 3) p.b[1][1] = addmod(p.b[1][1], delta, q);
        else if (w == 4) p.c[0] = addmod(p.c[0], delta, q);
        else if (w == 5) p.c[1] = addmod(p.c[1], delta, q);
        else if (w == 6) p.signals[1] = addmod(p.signals[1], delta, book.SNARK_FIELD());
        else p.signals[4] = (p.signals[4] + delta) % (1 << 40);
        uint256 r = _check(F.ALICE, 1, p);
        assertTrue(r != 0, "mutated proof must be refused");
        vm.prank(F.ALICE);
        try book.submitProof(1, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]) {
            fail();
        } catch {}
        assertEq(book.sealCount(), 0);
    }

    function testFuzz_wrongSenderNeverSeals(address who) public {
        vm.assume(who != F.ALICE);
        assertEq(_check(who, 1, F.P1()) & book.R_BAD_PROOF(), book.R_BAD_PROOF());
    }

    function testFuzz_poseidonInField(address who) public view {
        assertLt(book.accountHashOf(who), book.SNARK_FIELD());
    }

    function testFuzz_onCurveRejectsRandom(uint256 x, uint256 y) public view {
        x = bound(x, 1, book.SNARK_FIELD() - 1);
        y = bound(y, 0, book.SNARK_FIELD() - 1);
        vm.assume(!(x == F.ISSUER_AX && y == F.ISSUER_AY));
        // A random pair is on the curve with negligible probability; this checks the predicate is not trivially true.
        assertFalse(book.onBabyJubjub(x, y));
    }
}
