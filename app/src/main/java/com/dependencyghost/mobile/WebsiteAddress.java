package com.dependencyghost.mobile;

import java.net.IDN;
import java.net.InetAddress;
import java.util.Locale;

/** Shared URL normalization and public-destination checks for the scan form and browser bar. */
final class WebsiteAddress {
    private WebsiteAddress() { }

    static String normalize(String value) {
        String candidate = value == null ? "" : value.trim();
        if (!candidate.matches("(?i)^https?://.*")
                && candidate.matches("(?i)^[a-z0-9]+(?:-[a-z0-9]+)*$")) {
            candidate = candidate.toLowerCase(Locale.US) + ".com";
        }
        return candidate.matches("(?i)^https?://.*") ? candidate : "https://" + candidate;
    }

    static boolean isPublicHost(String host) {
        if (host == null || host.trim().isEmpty()) return false;
        String normalized = host.trim();
        if (normalized.startsWith("[") && normalized.endsWith("]")) {
            normalized = normalized.substring(1, normalized.length() - 1);
        }
        String lower = normalized.toLowerCase(Locale.US);
        if (lower.equals("localhost") || lower.endsWith(".localhost")
                || lower.endsWith(".local") || lower.endsWith(".internal")) return false;
        try {
            if (normalized.indexOf(':') < 0) {
                normalized = IDN.toASCII(normalized, IDN.USE_STD3_ASCII_RULES);
            }
            InetAddress[] addresses = InetAddress.getAllByName(normalized);
            if (addresses.length == 0) return false;
            for (InetAddress address : addresses) {
                if (!isPublicAddress(address.getAddress())) return false;
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isPublicAddress(byte[] address) {
        if (address == null) return false;
        if (address.length == 4) return isPublicIpv4(address, 0);
        if (address.length != 16) return false;

        // Android networks that are IPv6-only may synthesize DNS64 answers using
        // the well-known 64:ff9b::/96 prefix. Validate the embedded IPv4 destination
        // rather than rejecting every otherwise-public website on those networks.
        if (isWellKnownNat64(address)) return isPublicIpv4(address, 12);

        int first = address[0] & 0xff;
        int second = address[1] & 0xff;
        int third = address[2] & 0xff;
        int fourth = address[3] & 0xff;
        if ((first & 0xe0) != 0x20) return false; // Global unicast only.
        if (first == 0x20 && second == 0x01 && third == 0x0d && fourth == 0xb8) return false; // Documentation.
        return true;
    }

    private static boolean isWellKnownNat64(byte[] address) {
        if ((address[0] & 0xff) != 0x00 || (address[1] & 0xff) != 0x64
                || (address[2] & 0xff) != 0xff || (address[3] & 0xff) != 0x9b) return false;
        for (int i = 4; i < 12; i++) if (address[i] != 0) return false;
        return true;
    }

    private static boolean isPublicIpv4(byte[] address, int offset) {
        int a = address[offset] & 0xff;
        int b = address[offset + 1] & 0xff;
        if (a == 0 || a == 10 || a == 127 || a >= 224
                || (a == 100 && b >= 64 && b <= 127)
                || (a == 169 && b == 254)
                || (a == 172 && b >= 16 && b <= 31)
                || (a == 192 && (b == 0 || b == 2 || b == 88 || b == 168))
                || (a == 198 && (b == 18 || b == 19 || b == 51))
                || (a == 203 && b == 0)) return false;
        return true;
    }
}
