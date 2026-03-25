pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

template RecallDemo() {
    // private input
    signal input secret;

    // public inputs
    signal input batchId;      // will be public
    signal input actionHash;   // will be public

    // leaf = Poseidon(secret)
    component hash = Poseidon(1);
    hash.inputs[0] <== secret;
    signal leaf <== hash.out;

    // enforce actionHash = leaf
    actionHash === leaf;

    // enforce batchId is used (so the compiler doesn’t drop it)
    signal enforce <== batchId * 1 + leaf * 0;
    enforce === batchId;
}

// 👇 IMPORTANT: mark batchId and actionHash as public
component main {public [batchId, actionHash]} = RecallDemo();
