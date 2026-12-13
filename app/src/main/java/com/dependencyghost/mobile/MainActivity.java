package com.dependencyghost.mobile;

import android.app.Activity;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintManager;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView appView;
    private WebView scanView;
    private FrameLayout rootView;
    private WebViewAssetLoader assetLoader;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Set<String> requestHosts = new LinkedHashSet<>();
    private final Set<String> requestOrigins = new LinkedHashSet<>();
    private String scanHost = "";
    private String activeSessionId = "";
    private boolean scanFinished = false;
    private boolean resultDelivered = false;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(false);
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        rootView = new FrameLayout(this);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            rootView.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        appView = new WebView(this);
        WebSettings settings = appView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(false);
        AppBridge bridge = new AppBridge();
        appView.addJavascriptInterface(bridge, "DependencyGhostApp");
        appView.addJavascriptInterface(bridge, "PrivacyXRay");
        appView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !"appassets.androidplatform.net".equalsIgnoreCase(request.getUrl().getHost());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse local = assetLoader.shouldInterceptRequest(request.getUrl());
                return local != null ? local : blockedResponse();
            }
        });
        rootView.addView(appView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(rootView);
        appView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
    }

    private class AppBridge {
        @JavascriptInterface public void startInspection(String sessionId, String rawUrl) {
            handler.post(() -> {
                activeSessionId = sessionId == null ? "" : sessionId;
                beginScan(rawUrl);
            });
        }
        @JavascriptInterface public void exportJson(String filename, String json) {
            handler.post(() -> exportSession(filename, json));
        }
        @JavascriptInterface public void scan(String rawUrl) {
            handler.post(() -> { activeSessionId = ""; beginScan(rawUrl); });
        }
        @JavascriptInterface public void printReport(String html) {
            handler.post(() -> printReportHtml(html, "Dependency Ghost privacy report"));
        }
    }

    private void exportSession(String filename, String json) {
        try {
            File parent = new File(getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS), "Dependency-Ghost");
            if (!parent.exists() && !parent.mkdirs()) throw new Exception("Could not create the report folder.");
            String safeName = (filename == null ? "dependency-ghost-session.json" : filename).replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safeName.toLowerCase(Locale.US).endsWith(".json")) safeName += ".json";
            File output = new File(parent, safeName);
            try (FileOutputStream stream = new FileOutputStream(output)) {
                stream.write((json == null ? "{}" : json).getBytes(StandardCharsets.UTF_8));
            }
            Toast.makeText(this, "Session JSON saved. Opening the PDF report option.", Toast.LENGTH_LONG).show();
            printReportHtml(reportHtml(json), "Dependency Ghost privacy report");
        } catch (Exception e) {
            Toast.makeText(this, "Could not export session: " + safeMessage(e), Toast.LENGTH_LONG).show();
        }
    }

    private String reportHtml(String json) {
        StringBuilder html = new StringBuilder("<!doctype html><html><head><meta charset=\"utf-8\"><style>body{font:14px sans-serif;color:#20202a;margin:28px}h1{font-size:22px}h2{font-size:16px;margin:22px 0 5px}.muted{color:#666;font-size:11px}section{border-bottom:1px solid #ddd;padding:9px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px sans-serif;line-height:1.5}</style></head><body><h1>Dependency Ghost — Privacy X-Ray</h1><p class=\"muted\">On-device website privacy inspection. Findings are observations and heuristic indicators, not a security certification.</p>");
        try {
            JSONObject session = new JSONObject(json == null ? "{}" : json);
            html.append("<p><b>Website:</b> ").append(escapeHtml(session.optString("url", "Not recorded"))).append("<br><b>Status:</b> ").append(escapeHtml(session.optString("status", "unknown"))).append("<br><b>Created:</b> ").append(escapeHtml(session.optString("createdAt", "Not recorded"))).append("</p>");
            JSONArray events = session.optJSONArray("events");
            if (events != null) for (int i = 0; i < events.length(); i++) {
                JSONObject event = events.optJSONObject(i);
                if (event == null) continue;
                html.append("<section><h2>").append(escapeHtml(event.optString("label", event.optString("type", "Finding")))).append("</h2><p class=\"muted\">")
                        .append(escapeHtml(event.optString("type", ""))).append(" · ").append(escapeHtml(event.optString("evidence", ""))).append("</p><pre>")
                        .append(escapeHtml(event.optString("detail", ""))).append("</pre></section>");
            }
        } catch (Exception e) {
            html.append("<pre>").append(escapeHtml(json == null ? "" : json)).append("</pre>");
        }
        return html.append("</body></html>").toString();
    }

    private String escapeHtml(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    private void printReportHtml(String html, String title) {
        WebView printView = new WebView(this);
        printView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                if (manager != null) manager.print(title, view.createPrintDocumentAdapter(title), new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
            }
        });
        printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void beginScan(String rawUrl) {
        resultDelivered = false;
        try {
            URL parsed = new URL(rawUrl.trim().contains("://") ? rawUrl.trim() : "https://" + rawUrl.trim());
            if (!parsed.getProtocol().equalsIgnoreCase("https") && !parsed.getProtocol().equalsIgnoreCase("http")) throw new Exception("Only HTTP and HTTPS URLs are supported.");
            if (parsed.getUserInfo() != null) throw new Exception("URLs containing usernames or passwords are not accepted.");
            if (!isPublicHost(parsed.getHost())) throw new Exception("This address resolves to a private or reserved network. Scan blocked.");
            String url = parsed.toString();
            scanHost = parsed.getHost().toLowerCase(Locale.US);
            requestHosts.clear();
            requestOrigins.clear();
            scanFinished = false;
            resultDelivered = false;
            disposeScanView();
            scanView = new WebView(this);
            scanView.setAlpha(0f);
            scanView.setTranslationX(-10000f);
            rootView.addView(scanView, new FrameLayout.LayoutParams(1, 1));
            WebSettings s = scanView.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setLoadsImagesAutomatically(true);
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            scanView.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    String host = request.getUrl().getHost();
                    if (host != null) {
                        try {
                            if (!isPublicHost(host)) return blockedResponse();
                            URL requested = new URL(request.getUrl().toString());
                            String authority = requested.getHost().toLowerCase(Locale.US) + (requested.getPort() == -1 ? "" : ":" + requested.getPort());
                            String origin = requested.getProtocol().toLowerCase(Locale.US) + "://" + authority;
                            synchronized (requestHosts) { requestHosts.add(host.toLowerCase(Locale.US)); requestOrigins.add(request.getMethod().toUpperCase(Locale.US) + "\t" + origin); }
                        } catch (Exception ignored) { return blockedResponse(); }
                    }
                    return super.shouldInterceptRequest(view, request);
                }
                @Override public void onPageFinished(WebView view, String loadedUrl) {
                    if (scanFinished) return;
                    scanFinished = true;
                    view.evaluateJavascript("(function(){var a=[...document.querySelectorAll('a[href]')].map(x=>{var u=new URL(x.href);return{href:u.origin+u.pathname,text:(x.innerText||x.textContent||'').trim().slice(0,120)}}).filter(x=>/(privacy|cookie|data-protection|legal)/i.test(x.href+' '+x.text)).slice(0,80);var f=[...document.querySelectorAll('input,select,textarea')].map(x=>({type:x.type||x.tagName.toLowerCase(),name:x.name||'',id:x.id||'',placeholder:x.placeholder||'',label:(x.labels&&x.labels[0]?x.labels[0].innerText:'')||'',required:!!x.required}));var b=[...document.querySelectorAll('button,[role=button],input[type=button],input[type=submit]')].map(x=>(x.innerText||x.value||x.getAttribute('aria-label')||'').trim()).filter(x=>/(cookie|consent|accept|reject|privacy|preferences)/i.test(x)).slice(0,30);var c=document.cookie.split(';').map(x=>x.split('=')[0].trim()).filter(Boolean).join('; ');return JSON.stringify({url:location.href,title:document.title,links:a,forms:f,buttons:b,cookies:c})})()", value -> {
                        try {
                            String decoded = value == null ? "null" : value;
                            if (decoded.startsWith("\"") && decoded.endsWith("\"")) decoded = new org.json.JSONTokener(decoded).nextValue().toString();
                            JSONObject page = new JSONObject(decoded);
                            finishWithPolicy(page, url);
                        } catch (Exception e) { fail("The page loaded, but its scan data could not be read: " + safeMessage(e)); }
                    });
                }
                @Override public void onReceivedError(WebView view, WebResourceRequest req, android.webkit.WebResourceError error) {
                    if (req.isForMainFrame() && !scanFinished) fail("Could not load the website: " + error.getDescription());
                }
            });
            handler.postDelayed(() -> { if (!scanFinished) fail("Scan timed out. Try another website or retry later."); }, 30000);
            handler.postDelayed(() -> { if (!resultDelivered) fail("Privacy analysis timed out. Try again later."); }, 65000);
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.removeAllCookies(success -> {
                cookieManager.flush();
                if (scanView != null && !scanFinished) scanView.loadUrl(url);
            });
        } catch (Exception e) { fail("Invalid or unsafe URL: " + safeMessage(e)); }
    }

    private void finishWithPolicy(JSONObject page, String startUrl) {
        new Thread(() -> {
            JSONObject result = new JSONObject();
            try {
                JSONArray links = page.optJSONArray("links");
                String policyUrl = "";
                if (links != null) for (int i=0;i<links.length();i++) {
                    JSONObject link = links.optJSONObject(i); if (link == null) continue;
                    String href = link.optString("href", "");
                    String label = link.optString("text", "");
                    String candidate = (href + " " + label).toLowerCase(Locale.US);
                    if (candidate.matches(".*(privacy|cookie|data-protection|legal).*") && sameSite(startUrl, href)) { policyUrl = href; break; }
                }
                JSONObject policy = policyUrl.isEmpty() ? new JSONObject() : fetchPolicy(policyUrl, startUrl);
                if (policy.optString("url", "").isEmpty()) {
                    URL origin = new URL(startUrl);
                    String base = origin.getProtocol() + "://" + origin.getAuthority();
                    String[] paths = {"/privacy", "/privacy-policy", "/legal/privacy", "/cookie-policy"};
                    for (String path : paths) {
                        JSONObject candidate = fetchPolicy(base + path, startUrl);
                        if (!candidate.optString("url", "").isEmpty()) { policy = candidate; break; }
                    }
                }
                synchronized (requestHosts) {
                    JSONArray hosts = new JSONArray(); for (String h : requestHosts) hosts.put(h);
                    JSONArray origins = new JSONArray(); for (String request : requestOrigins) origins.put(request);
                    result.put("requestHosts", hosts);
                    result.put("requestOrigins", origins);
                }
                page.put("url", redactQuery(page.optString("url", startUrl)));
                result.put("page", page);
                result.put("policy", policy);
                result.put("scanUrl", redactQuery(startUrl));
                String cookieHeader = CookieManager.getInstance().getCookie(startUrl);
                page.put("cookies", cookieNames(page.optString("cookies", "")));
                result.put("cookieHeader", cookieNames(cookieHeader == null ? "" : cookieHeader));
                String json = result.toString();
                handler.post(() -> deliver(json));
            } catch (Exception e) { fail("Scan could not be completed: " + safeMessage(e)); }
        }).start();
    }

    private JSONArray buildPrivacyEvents(JSONObject scan) throws Exception {
        JSONArray events = new JSONArray();
        JSONObject page = scan.optJSONObject("page");
        JSONObject policy = scan.optJSONObject("policy");
        if (page == null) page = new JSONObject();
        String url = scan.optString("scanUrl", page.optString("url", ""));
        String title = page.optString("title", "(untitled page)");
        addEvent(events, "user_action", "Website inspected: " + title, "On-device page scan completed. URL: " + url + ". The scan did not submit forms, activate consent buttons, or send test values.", "observed", url);

        JSONArray hosts = scan.optJSONArray("requestHosts");
        JSONArray origins = scan.optJSONArray("requestOrigins");
        if (origins != null) for (int i = 0; i < origins.length() && i < 20 && events.length() < 50; i++) {
            String[] parts = origins.optString(i, "").split("\\t", 2);
            if (parts.length == 2) addNetworkEvent(events, parts[0], parts[1]);
        }

        String cookies = scan.optString("cookieHeader", "");
        if (cookies.isEmpty()) cookies = page.optString("cookies", "");
        if (!cookies.isEmpty()) addEvent(events, "dom_mutation", "Cookie names visible to page script",
                "Names: " + cookies + ". JavaScript-visible cookies only; Secure, HttpOnly, SameSite and expiry attributes are not available through this observation.", "observed", "document.cookie");

        JSONArray forms = page.optJSONArray("forms");
        if (forms != null) for (int i = 0; i < forms.length() && events.length() < 60; i++) {
            JSONObject field = forms.optJSONObject(i); if (field == null) continue;
            String name = firstNonEmpty(field.optString("label", ""), field.optString("name", ""), field.optString("id", ""), field.optString("placeholder", ""), field.optString("type", "field"));
            String category = classifyField(field);
            addEvent(events, "dom_mutation", "Form field present: " + name,
                    "Heuristic field category: " + category + "; type: " + field.optString("type", "unknown") + "; required: " + field.optBoolean("required", false) + ". Presence does not prove the field was submitted or that data was collected.", "observed", "form field");
        }

        JSONArray buttons = page.optJSONArray("buttons");
        if (buttons != null && buttons.length() > 0) {
            addEvent(events, "user_action", "Consent-related controls observed",
                    "Controls: " + join(buttons, ", ") + ". The scan did not click these controls and did not run before/after consent storage or network trials.", "observed", "page controls");
        } else {
            addEvent(events, "user_action", "No consent control identified",
                    "The scan did not find a button whose visible text matched common consent-related terms. This does not prove that no consent interface exists.", "inferred", "page controls");
        }

        String policyText = policy == null ? "" : policy.optString("text", "");
        String policyUrl = policy == null ? "" : policy.optString("url", "");
        if (!policyText.isEmpty()) {
            addEvent(events, "api_response", "Privacy policy located", "Source: " + policyUrl + "\nExtracted policy text (truncated): " + policyText.substring(0, Math.min(1200, policyText.length())), "observed", policyUrl);
            String[] categories = {"Identity", "Contact details", "Location", "Device and usage", "Financial", "Health", "Children", "Sharing with third parties", "Advertising and tracking", "Retention"};
            String[] regex = {"(?i)\\b(name|identity|date of birth|age)\\b", "(?i)\\b(email|phone|address|contact)\\b", "(?i)\\b(location|geolocation|gps)\\b", "(?i)\\b(device|browser|ip address|usage|log data)\\b", "(?i)\\b(payment|financial|billing|card)\\b", "(?i)\\b(health|medical|biometric)\\b", "(?i)\\b(child|children|minor)\\b", "(?i)\\b(share|disclos|third[- ]party|partner|service provider)\\b", "(?i)\\b(advertis|track|cookie|analytics|personaliz)\\b", "(?i)\\b(retain|retention|delete|storage period)\\b"};
            String[] sentences = policyText.split("(?<=[.!?])\\s+");
            for (int c = 0; c < categories.length && events.length() < 60; c++) {
                String matched = "";
                for (String sentence : sentences) if (sentence.matches("(?s).*" + regex[c] + ".*")) { matched = sentence.trim(); break; }
                if (!matched.isEmpty()) addEvent(events, "api_response", "Policy mentions: " + categories[c],
                        "Heuristic text match; not a legal interpretation. Excerpt: " + matched.substring(0, Math.min(500, matched.length())), "inferred", policyUrl);
            }
        } else {
            addEvent(events, "api_error", "Privacy policy text not found", "The scan did not retrieve a same-site privacy policy from links or common paths. A policy may exist elsewhere or require interaction.", "inferred", url);
        }

        int thirdPartyHosts = 0;
        if (hosts != null) for (int i = 0; i < hosts.length(); i++) if (!hosts.optString(i, "").equalsIgnoreCase(scanHost)) thirdPartyHosts++;
        StringBuilder comparison = new StringBuilder("Heuristic declaration/observation comparison only. ");
        if (policyText.isEmpty()) comparison.append("No policy text was retrieved, so declared collection could not be compared. ");
        else comparison.append("Policy keywords were compared with visible form fields, JavaScript-readable cookie names, and requested hosts. ");
        comparison.append("This is not a controlled consent-before/after experiment; a request host or form field alone does not establish collection, purpose, or policy violation.");
        addEvent(events, "api_response", "Policy and observed-surface comparison", comparison.toString(), "inferred", url);

        int score = 0;
        StringBuilder scoreFactors = new StringBuilder();
        if (policyText.isEmpty()) { score += 18; scoreFactors.append("+18 policy text not found; "); }
        if (!policyText.matches("(?is).*\\b(retain|retention|storage period|delete).*")) { score += 15; scoreFactors.append("+15 no clear retention keyword found; "); }
        if (policyText.matches("(?is).*(share|disclos|third[- ]party|partner|service provider).*")) { score += 20; scoreFactors.append("+20 policy mentions sharing/disclosure; "); }
        if (forms != null && forms.length() > 0) { score += 10; scoreFactors.append("+10 visible form fields present (not judged unnecessary); "); }
        if (thirdPartyHosts > 0) { score += 15; scoreFactors.append("+15 one or more non-page hosts observed; "); }
        boolean consentControls = buttons != null && buttons.length() > 0;
        if (!consentControls) { score += 20; scoreFactors.append("+20 consent controls not identified on initial page; "); }
        score = Math.min(100, score);
        String band = score <= 25 ? "Lower concern" : score <= 50 ? "Moderate concern" : score <= 75 ? "High concern" : "Very high concern";
        addEvent(events, "api_response", "Heuristic privacy score: " + score + "/100 — " + band,
                "Prototype factors: " + (scoreFactors.length() == 0 ? "no listed factors triggered" : scoreFactors.toString()) + "Score bands: 0–25 lower, 26–50 moderate, 51–75 high, 76–100 very high. A missing keyword or observed connection is not proof of wrongdoing; this is not a legal or official standard.", "inferred", url);
        addEvent(events, "user_action", "Scan limitations", "The scan did not perform automatic before/after consent trials, submit forms, inspect encrypted payloads, or expose full cookie attributes (Secure, HttpOnly, SameSite, expiry). Findings should be treated as screening evidence only.", "observed", "on-device scanner");
        return events;
    }

    private void addEvent(JSONArray events, String type, String label, String detail, String evidence, String source) throws Exception {
        JSONObject event = new JSONObject();
        event.put("id", "px_" + System.nanoTime() + "_" + events.length());
        event.put("type", type);
        event.put("label", label);
        event.put("detail", detail);
        event.put("time", timestampUtc());
        event.put("evidence", evidence);
        event.put("source", source);
        events.put(event);
    }

    private String classifyField(JSONObject field) {
        String value = (field.optString("label", "") + " " + field.optString("name", "") + " " + field.optString("id", "") + " " + field.optString("placeholder", "") + " " + field.optString("type", "")).toLowerCase(Locale.US);
        if (value.matches("(?s).*(email|phone|mobile|telephone|contact).*")) return "Contact";
        if (value.matches("(?s).*(latitude|longitude|gps|location|city|postal|zip|country|street|address).*")) return "Location / address";
        if (value.matches("(?s).*(name|birth|age|gender|identity).*")) return "Identity / personal";
        if (value.matches("(?s).*(card|bank|payment|billing|cvv|iban).*")) return "Financial";
        if (value.matches("(?s).*(health|medical|diagnos|biometric).*")) return "Health / sensitive";
        if (value.matches("(?s).*(search|history|device|browser|usage|ip).*")) return "Activity / device";
        return "Unclassified";
    }

    private void addNetworkEvent(JSONArray events, String method, String origin) throws Exception {
        JSONObject event = new JSONObject();
        event.put("id", "px_net_" + System.nanoTime() + "_" + events.length());
        event.put("type", "network_request");
        event.put("label", method + " " + origin + " (origin only)");
        event.put("detail", "The on-device WebView observed a " + method + " request to this origin during page loading. Path, query and fragment are omitted for privacy; initiator, payload, response status and transfer purpose were not captured.");
        event.put("time", timestampUtc()); event.put("evidence", "observed");
        event.put("source", "Android WebView — initiator unavailable");
        event.put("method", method); event.put("url", origin);
        events.put(event);
    }

    private String join(JSONArray values, String delimiter) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < values.length(); i++) {
            if (i > 0) out.append(delimiter);
            out.append(values.optString(i, ""));
        }
        return out.toString();
    }

    private String firstNonEmpty(String... values) {
        for (String value : values) if (value != null && !value.trim().isEmpty()) return value.trim();
        return "field";
    }

    private JSONObject fetchPolicy(String address, String pageUrl) {
        JSONObject out = new JSONObject();
        HttpURLConnection connection = null;
        try {
            URL current = new URL(address);
            URL original = new URL(pageUrl);
            if (!sameOrigin(original, current) || !isPublicHost(current.getHost())) return out;
            for (int redirects=0; redirects<4; redirects++) {
                connection = (HttpURLConnection) current.openConnection();
                connection.setConnectTimeout(6000); connection.setReadTimeout(8000);
                connection.setInstanceFollowRedirects(false); connection.setRequestProperty("User-Agent", "PrivacyXRay/1.0 (on-device privacy inspection)");
                int code = connection.getResponseCode();
                if (code >= 300 && code < 400) {
                    String next = connection.getHeaderField("Location"); connection.disconnect(); connection = null;
                    if (next == null) return out;
                    current = new URL(current, next); if (!sameOrigin(original, current) || !isPublicHost(current.getHost())) return out; continue;
                }
                if (code < 200 || code >= 300) return out;
                InputStream in = connection.getInputStream();
                if (in == null) return out;
                ByteArrayOutputStream bytes = new ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n;
                while ((n=in.read(buf))>0 && bytes.size()<900000) bytes.write(buf,0,Math.min(n,900000-bytes.size()));
                String html = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
                String text = html.replaceAll("(?is)<(script|style|noscript)[^>]*>.*?</\\1>", " ").replaceAll("(?s)<[^>]+>", " ").replaceAll("&nbsp;|&#160;", " ").replaceAll("&amp;", "&").replaceAll("&quot;", "\"").replaceAll("&#39;|&apos;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("\\s+", " ").trim();
                out.put("url", redactQuery(current.toString())); out.put("text", text.substring(0, Math.min(24000, text.length()))); out.put("status", code); return out;
            }
        } catch (Exception ignored) { }
        finally { if (connection != null) connection.disconnect(); }
        return out;
    }

    private boolean sameSite(String a, String b) {
        try { return new URL(a).getHost().equalsIgnoreCase(new URL(b).getHost()); } catch(Exception e) { return false; }
    }

    private boolean sameOrigin(URL a, URL b) {
        int portA = a.getPort() == -1 ? a.getDefaultPort() : a.getPort();
        int portB = b.getPort() == -1 ? b.getDefaultPort() : b.getPort();
        return a.getUserInfo() == null && b.getUserInfo() == null && a.getProtocol().equalsIgnoreCase(b.getProtocol()) && a.getHost().equalsIgnoreCase(b.getHost()) && portA == portB;
    }

    private String cookieNames(String header) {
        StringBuilder names = new StringBuilder();
        for (String item : header.split(";")) {
            int equals = item.indexOf('=');
            String name = (equals >= 0 ? item.substring(0, equals) : item).trim();
            if (!name.isEmpty()) {
                if (names.length() > 0) names.append("; ");
                names.append(name);
            }
        }
        return names.toString();
    }

    private String redactQuery(String address) {
        try {
            URL url = new URL(address);
            return url.getProtocol() + "://" + url.getAuthority() + url.getPath();
        } catch (Exception e) { return ""; }
    }

    private boolean isPublicHost(String host) {
        if (host == null || host.isEmpty() || host.equalsIgnoreCase("localhost") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
        try {
            for (InetAddress ip : InetAddress.getAllByName(host)) {
                if (ip.isAnyLocalAddress() || ip.isLoopbackAddress() || ip.isLinkLocalAddress() || ip.isSiteLocalAddress() || ip.isMulticastAddress()) return false;
                byte[] b=ip.getAddress();
                if (b.length==4) {
                    int a=b[0]&255, c=b[1]&255;
                    if (a==0 || a==10 || a==127 || a>=224 || (a==100&&c>=64&&c<=127) || (a==169&&c==254) || (a==172&&c>=16&&c<=31) || (a==192&&(c==0||c==2||c==88||c==168)) || (a==198&&(c==18||c==19||c==51)) || (a==203&&c==0)) return false;
                } else if (b.length==16) {
                    int first=b[0]&255, second=b[1]&255, third=b[2]&255, fourth=b[3]&255;
                    if ((first&0xe0)!=0x20 || (first==0x20&&second==0x01&&third==0x0d&&fourth==0xb8)) return false;
                }
            }
            return true;
        } catch(Exception e) { return false; }
    }

    private WebResourceResponse blockedResponse() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", java.util.Collections.singletonMap("Access-Control-Allow-Origin", "*"), new ByteArrayInputStream("blocked by Dependency Ghost local security checks".getBytes(StandardCharsets.UTF_8)));
    }

    private void deliver(String json) {
        if (appView == null || resultDelivered) return;
        resultDelivered = true;
        String id = activeSessionId;
        activeSessionId = "";
        try {
            if (!id.isEmpty()) {
                JSONArray events = buildPrivacyEvents(new JSONObject(json));
                for (int i = 0; i < events.length(); i++) {
                    JSONObject event = events.getJSONObject(i);
                    String status = i == events.length() - 1 ? "completed" : "recording";
                    String script = "if(window.__dgUpdateLocalSession){window.__dgUpdateLocalSession(" + JSONObject.quote(id) + "," + JSONObject.quote(event.toString()) + "," + JSONObject.quote(status) + ");}";
                    appView.evaluateJavascript(script, null);
                }
            } else {
                appView.evaluateJavascript("if(window.onNativeScan){window.onNativeScan(" + JSONObject.quote(json) + ");}", null);
            }
        } catch (Exception e) {
            sendSessionError(id, "Could not format privacy findings: " + safeMessage(e));
        }
        disposeScanView();
    }

    private void fail(String message) {
        handler.post(() -> {
            if (resultDelivered) return;
            resultDelivered = true;
            String id = activeSessionId;
            activeSessionId = "";
            if (!id.isEmpty()) sendSessionError(id, message);
            else if (appView != null) appView.evaluateJavascript("if(window.onNativeScanError){window.onNativeScanError(" + JSONObject.quote(message) + ");}", null);
            disposeScanView();
        });
    }

    private void sendSessionError(String id, String message) {
        try {
            JSONObject event = new JSONObject();
            event.put("id", "px_error_" + System.nanoTime()); event.put("type", "api_error");
            event.put("label", "Privacy inspection did not complete"); event.put("detail", message);
            event.put("time", timestampUtc()); event.put("evidence", "observed"); event.put("source", "on-device scanner");
            String script = "if(window.__dgUpdateLocalSession){window.__dgUpdateLocalSession(" + JSONObject.quote(id) + "," + JSONObject.quote(event.toString()) + ",\"failed\");}";
            if (appView != null) appView.evaluateJavascript(script, null);
        } catch (Exception ignored) { }
    }

    private void disposeScanView() {
        if (scanView == null) return;
        scanView.stopLoading();
        if (scanView.getParent() instanceof ViewGroup) ((ViewGroup) scanView.getParent()).removeView(scanView);
        scanView.destroy();
        scanView = null;
    }
    private String timestampUtc() {
        java.text.SimpleDateFormat format = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return format.format(new java.util.Date());
    }
    private String safeMessage(Exception e) { String m=e.getMessage(); return m == null ? e.getClass().getSimpleName() : m; }
    @Override public void onBackPressed() { if (appView != null && appView.canGoBack()) appView.goBack(); else super.onBackPressed(); }
}
