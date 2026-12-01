// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ZkrynGateBook} from "../src/ZkrynGateBook.sol";
import {ZkrynSealVerifier} from "../src/ZkrynSealVerifier.sol";
import {ZkrynFixtures as F} from "./ZkrynFixtures.sol";

/// Drives the book with every fixture proof from random senders, random times and rule closures.
contract ZkrynBookActor is Test {
    ZkrynGateBook public book;
    address public admin;
    uint256 public accepted;
    address[3] internal senders = [F.ALICE, F.BOB, address(0xCAFE)];

    constructor(ZkrynGateBook b, address a) {
        book = b;
        admin = a;
    }

    function _proof(uint256 i) internal pure returns (F.Proof memory) {
        i = i % 5;
        if (i == 0) return F.P1();
        if (i == 1) return F.P2();
        if (i == 2) return F.P3();
        if (i == 3) return F.P4();
        return F.P5();
    }

    function submit(uint256 which, uint256 sender, uint256 ruleId, uint256 dt) external {
        vm.warp(F.T + bound(dt, 0, 8 days));
        F.Proof memory p = _proof(which);
        ruleId = bound(ruleId, 0, 4);
        vm.prank(senders[sender % 3]);
        try book.submitProof(ruleId, p.a, p.b, p.c, uint40(p.signals[4]), p.signals[1]) {
            accepted++;
        } catch {}
    }

    function close(uint256 ruleId) external {
        ruleId = bound(ruleId, 1, 3);
        vm.prank(admin);
        try book.closeRule(ruleId) {} catch {}
    }
}

contract ZkrynGateBookInvariantTest is Test {
    ZkrynGateBook book;
    ZkrynBookActor actor;
    address admin = address(0xAD);

    function setUp() public {
        vm.warp(F.T);
        book = new ZkrynGateBook(new ZkrynSealVerifier());
        vm.startPrank(admin);
        book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "a");
        book.createRule(F.TSLA, 100, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "b");
        book.createRule(F.TSLA, 400, F.ISSUER_AX, F.ISSUER_AY, uint40(F.T - 1 days), uint40(F.T + 30 days), 7 days, "c");
        vm.stopPrank();
        actor = new ZkrynBookActor(book, admin);
        targetContract(address(actor));
    }

    /// Only the four honest fixtures, each by its own account on its own rule, can ever seal: at most 4 seals.
    function invariant_onlyHonestProofsSeal() public view {
        assertLe(book.sealCount(), 4);
        assertEq(book.sealCount(), actor.accepted());
        assertFalse(book.nullifierUsed(F.P5().signals[1]), "rogue issuer never seals");
    }

    /// Every seal's account hash is Poseidon(account), and its nullifier is marked used.
    function invariant_sealsAreBound() public view {
        uint256 n = book.sealCount();
        uint256 perRule;
        for (uint256 i = 1; i <= n; i++) {
            ZkrynGateBook.Seal memory s = book.getSeal(i);
            assertEq(s.accountHash, book.accountHashOf(s.account));
            assertTrue(book.nullifierUsed(s.nullifier));
            assertTrue(s.ruleId == 1 || s.ruleId == 2, "rule 3 (400 units) never met by these records");
        }
        for (uint256 r = 1; r <= 3; r++) perRule += book.sealCountOf(r);
        assertEq(perRule, n);
    }

    /// The book never holds ETH.
    function invariant_noFunds() public view {
        assertEq(address(book).balance, 0);
    }
}
