package com.dependencyghost.mobile;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class WebsiteAddressTest {
    @Test public void normalizesWebsiteNamesAndPreservesFullUrls() {
        assertEquals("https://flipkart.com", WebsiteAddress.normalize("  Flipkart  "));
        assertEquals("https://example.co.uk/path?q=1", WebsiteAddress.normalize("example.co.uk/path?q=1"));
        assertEquals("http://example.com/a", WebsiteAddress.normalize("http://example.com/a"));
    }

    @Test public void acceptsPublicIpv4AndRejectsPrivateIpv4() {
        assertTrue(WebsiteAddress.isPublicAddress(new byte[] {8, 8, 8, 8}));
        assertFalse(WebsiteAddress.isPublicAddress(new byte[] {(byte) 192, (byte) 168, 1, 10}));
        assertFalse(WebsiteAddress.isPublicAddress(new byte[] {10, 0, 0, 1}));
    }

    @Test public void validatesWellKnownNat64ByItsEmbeddedIpv4Address() {
        byte[] publicNat64 = nat64(8, 8, 8, 8);
        byte[] privateNat64 = nat64(10, 0, 0, 1);
        assertTrue(WebsiteAddress.isPublicAddress(publicNat64));
        assertFalse(WebsiteAddress.isPublicAddress(privateNat64));
    }

    @Test public void rejectsLocalAndDocumentationIpv6ButAllowsGlobalUnicast() {
        assertTrue(WebsiteAddress.isPublicAddress(new byte[] {
                0x20, 0x01, 0x48, 0x60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}));
        assertFalse(WebsiteAddress.isPublicAddress(new byte[] {
                0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}));
        assertFalse(WebsiteAddress.isPublicAddress(new byte[] {
                0x20, 0x01, 0x0d, (byte) 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}));
    }

    private byte[] nat64(int a, int b, int c, int d) {
        byte[] address = new byte[16];
        address[1] = 0x64;
        address[2] = (byte) 0xff;
        address[3] = (byte) 0x9b;
        address[12] = (byte) a;
        address[13] = (byte) b;
        address[14] = (byte) c;
        address[15] = (byte) d;
        return address;
    }
}
