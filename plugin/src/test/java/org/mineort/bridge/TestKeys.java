package org.mineort.bridge;

import java.security.PublicKey;

public final class TestKeys {
    private TestKeys() {}

    public static PublicKey publicKey(String base64) {
        return BridgeConfig.publicKey(base64);
    }
}
