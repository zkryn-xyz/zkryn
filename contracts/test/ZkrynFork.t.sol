// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {ZkrynGateBook} from "../src/ZkrynGateBook.sol";
import {ZkrynSealVerifier} from "../src/ZkrynSealVerifier.sol";
import {ZkrynFixtures as F} from "./ZkrynFixtures.sol";

interface IERC20Meta {
    function symbol() external view returns (string memory);
}

/// Fork tests against Robinhood Chain mainnet. Run:
///   forge test --match-contract Fork --fork-url <robinhood rpc> --evm-version cancun -vv
contract ZkrynForkTest is Test {
    modifier onlyFork() {
        if (block.chainid != 4663) {
            console2.log("skipped: not a Robinhood Chain fork");
            return;
        }
        _;
    }

    function test_fork_verifierGas() public onlyFork {
        ZkrynSealVerifier v = new ZkrynSealVerifier();
        F.Proof memory p = F.P1();
        uint256 g = gasleft();
        bool ok = v.verifyProof(p.a, p.b, p.c, p.signals);
        uint256 used = g - gasleft();
        assertTrue(ok);
        console2.log("verifyProof gas on Robinhood Chain fork:", used);
        assertLt(used, 400_000);
    }

    function test_fork_sealEndToEnd() public onlyFork {
        // The fixture's record time is in the past relative to the fork: open a rule around it, then warp next to it.
        ZkrynGateBook book = new ZkrynGateBook(new ZkrynSealVerifier());
        assertGt(book.chainBlock(), 100_000_000, "Robinhood Chain block numbers, not the parent chain's");
        assertEq(IERC20Meta(F.TSLA).symbol(), "TSLA", "asset is the live TSLA stock token");
        vm.warp(F.T + 120);
        book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "fork");
        F.Proof memory p = F.P1();
        vm.prank(F.ALICE);
        uint256 g = gasleft();
        book.submitProof(1, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]);
        console2.log("submitProof gas (first seal) on fork:", g - gasleft());
        assertEq(book.sealCount(), 1);
    }
}
