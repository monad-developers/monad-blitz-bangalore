// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {Script, console} from "forge-std/Script.sol";
import {ContractRegistry} from "../src/ContractRegistry.sol";

contract DeployRegistry is Script {
    ContractRegistry public registry;

    function setUp() public {}

    function run() public {
        vm.startBroadcast();

        registry = new ContractRegistry();

        console.log("ContractRegistry deployed to:", address(registry));

        vm.stopBroadcast();
    }
}
