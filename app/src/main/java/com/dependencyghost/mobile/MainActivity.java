package com.dependencyghost.mobile;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintManager;
import android.view.ViewGroup;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.text.InputType;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.widget.FrameLayout;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView appView;
    private FrameLayout rootView;
    private InteractiveBrowserView browserOverlay;
    private OnBackInvokedCallback backInvokedCallback;
    private WebViewAssetLoader assetLoader;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<JSONObject> interactionEvents = new ArrayList<>();
    private final Map<String, JSONObject> networkEventsByAction = new LinkedHashMap<>();
    private final Map<String, JSONObject> domEventsByAction = new LinkedHashMap<>();
    private final Map<String, JSONObject> pageSnapshotEvents = new LinkedHashMap<>();
    private final Map<String, JSONObject> consoleEventsByAction = new LinkedHashMap<>();
    private final Map<String, String> actionLabels = new LinkedHashMap<>();
    private String initialScanUrl = "";
    private String latestPageUrl = "";
    private String activeSessionId = "";
    private String pageLoadActionId = "";
    private String lastUserActionId = "";
    private long lastUserActionAtMillis = 0;
    private boolean pageLoadCaptureActive = false;
    private JSONObject latestPageSnapshot = new JSONObject();
    private int loadedPages = 0;
    private boolean browserFinalizing = false;
    private boolean resultDelivered = false;
    private long scanGeneration = 0;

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
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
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
        FrameLayout.LayoutParams appParams = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        appParams.topMargin = dp(48);
        rootView.addView(appView, appParams);
        rootView.addView(createAppBackBar(), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48), Gravity.TOP));
        setContentView(rootView);
        appView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            backInvokedCallback = () -> {
                if (!navigateBackInApp()) finish();
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backInvokedCallback);
        }
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private View createAppBackBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(8), 0, dp(8), 0);
        bar.setBackgroundColor(Color.rgb(24, 25, 31));

        TextView backButton = new TextView(this);
        backButton.setText("‹  Back");
        backButton.setContentDescription("Go back to the previous screen");
        backButton.setTextColor(Color.WHITE);
        backButton.setTextSize(16);
        backButton.setGravity(Gravity.CENTER);
        backButton.setPadding(dp(12), 0, dp(12), 0);
        backButton.setMinWidth(dp(88));
        backButton.setBackgroundColor(Color.rgb(43, 45, 53));
        backButton.setClickable(true);
        backButton.setFocusable(true);
        backButton.setOnClickListener(view -> {
            if (!navigateBackInApp()) {
                Toast.makeText(this, "You are already on the first screen.", Toast.LENGTH_SHORT).show();
            }
        });
        bar.addView(backButton, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return bar;
    }

    private boolean navigateBackInApp() {
        if (browserOverlay != null) {
            WebView browser = browserOverlay.getWebView();
            if (browser != null && browser.canGoBack()) browser.goBack();
            else finalizeInteractiveInspection();
            return true;
        }
        if (appView != null && appView.canGoBack()) {
            appView.goBack();
            return true;
        }
        return false;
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
        browserFinalizing = false;
        try {
            String candidate = rawUrl == null ? "" : rawUrl.trim();
            if (candidate.isEmpty()) throw new Exception("Enter a website name such as Flipkart or google.com.");
            URL parsed = new URL(WebsiteAddress.normalize(candidate));
            if (!parsed.getProtocol().equalsIgnoreCase("https") && !parsed.getProtocol().equalsIgnoreCase("http")) throw new Exception("Only HTTP and HTTPS websites are supported.");
            if (parsed.getUserInfo() != null) throw new Exception("URLs containing usernames or passwords are not accepted.");
            if (browserOverlay != null) closeBrowserOverlay();
            String url = parsed.toString();
            String host = parsed.getHost();
            long generation = ++scanGeneration;
            Toast.makeText(this, "Checking the website address…", Toast.LENGTH_SHORT).show();
            new Thread(() -> {
                boolean publicHost = MainActivity.this.isPublicHost(host);
                handler.post(() -> {
                    if (generation != scanGeneration || resultDelivered || isFinishing() || isDestroyed()) return;
                    if (!publicHost) {
                        fail("Could not verify this website as a public address. Check your connection and DNS; private or reserved network destinations are blocked.");
                        return;
                    }
                    openInteractiveBrowser(url);
                });
            }, "DependencyGhostHostCheck").start();
        } catch (Exception e) {
            fail("Could not validate the requested public HTTP/HTTPS URL. Check the address and try again.");
        }
    }

    private void openInteractiveBrowser(String url) {
        initialScanUrl = url;
        latestPageUrl = safeOrigin(url);
        loadedPages = 0;
        latestPageSnapshot = new JSONObject();
        interactionEvents.clear();
        networkEventsByAction.clear();
        domEventsByAction.clear();
        pageSnapshotEvents.clear();
        consoleEventsByAction.clear();
        actionLabels.clear();
        lastUserActionId = "";
        lastUserActionAtMillis = 0;
        pageLoadCaptureActive = false;
        pageLoadActionId = "";
        appView.setVisibility(View.INVISIBLE);

        browserOverlay = new InteractiveBrowserView(this, initialScanUrl, new InteractiveBrowserView.Listener() {
            @Override public boolean isPublicHost(String requestedHost) {
                return MainActivity.this.isPublicHost(requestedHost);
            }
            @Override public void onRequest(String method, String origin) {
                handler.post(() -> {
                    if (resultDelivered || browserFinalizing) return;
                    String requestMethod = method == null ? "GET" : method.toUpperCase(Locale.US);
                    String pageActionAtRequest = pageLoadCaptureActive ? pageLoadActionId : "";
                    String requestId = "req-" + System.nanoTime();
                    WebView current = browserOverlay == null ? null : browserOverlay.getWebView();
                    if (current == null) return;
                    current.evaluateJavascript("Date.now()-(window.__dgCurrentActionAt||0)<10000?(window.__dgCurrentActionId||''):''", value -> {
                        String actionId = value == null ? "" : value;
                        if (actionId.length() >= 2 && actionId.startsWith("\"") && actionId.endsWith("\"")) actionId = actionId.substring(1, actionId.length() - 1);
                        if (!actionId.matches("tap-[0-9]+-[0-9]+")) actionId = pageActionAtRequest;
                        if (!actionId.isEmpty()) saveNetworkEvent(requestId, requestMethod, origin, actionId);
                    });
                });
            }
            @Override public void onNavigationStarted(String visitedUrl) {
                if (resultDelivered) return;
                loadedPages++;
                latestPageUrl = safeOrigin(visitedUrl);
                pageLoadActionId = "page-" + loadedPages;
                pageLoadCaptureActive = true;
                String navigationLabel = loadedPages == 1 ? "You opened " + latestPageUrl : "Page navigation: " + latestPageUrl;
                String navigationDetail = "CSE concept — DNS, URL routing and HTTP request/response: the browser resolves the host and requests this page; HTTPS also uses TLS to protect the connection. Only the origin is recorded. This page load followed your browsing session; a redirect may have been initiated automatically by the site.";
                JSONObject navigation = recordInteractiveEvent(loadedPages == 1 ? "user_action" : "navigation", navigationLabel, navigationDetail, "observed", "Android WebView navigation", latestPageUrl);
                if (navigation != null) {
                    try { navigation.put("action_id", pageLoadActionId); } catch (Exception ignored) { }
                    actionLabels.put(pageLoadActionId, navigationLabel);
                }
            }
            @Override public void onPageSnapshot(JSONObject page) {
                recordPageSnapshot(page);
                pageLoadCaptureActive = false;
            }
            @Override public void onUserAction(String actionId, String target) {
                if (actionId == null || actionId.isEmpty()) return;
                lastUserActionId = actionId;
                lastUserActionAtMillis = System.currentTimeMillis();
                String description = target == null || target.trim().isEmpty() ? "interactive element" : target.trim();
                String lowerDescription = description.toLowerCase(Locale.US);
                String label = lowerDescription.startsWith("form submission") ? "You submitted a form"
                        : lowerDescription.startsWith("changed ") ? "You " + description
                        : "You clicked " + description;
                String detail = "CSE concept — event-driven programming and DOM event handling: the browser dispatched this user action and the site's JavaScript may respond by changing page state or sending a request. The action target is a bounded accessible label/element description; typed text and form values are never recorded. Observation alone does not reveal the site's exact source code.";
                JSONObject action = recordInteractiveEvent("user_action", label, detail, "observed", "Android WebView click monitor", latestPageUrl);
                if (action != null) {
                    try { action.put("action_id", actionId); } catch (Exception ignored) { }
                    actionLabels.put(actionId, label);
                }
            }
            @Override public void onDomMutations(int count, String types, String actionId) {
                if (actionId == null || actionId.isEmpty() || count <= 0) return;
                JSONObject existing = domEventsByAction.get(actionId);
                int total = Math.min(10000, count + (existing == null ? 0 : existing.optInt("mutation_count", 0)));
                String detail = "CSE concept — DOM tree and event-driven rendering: after “" + actionLabel(actionId, "the action") + "”, the browser observed " + total + " relevant DOM mutation record(s) (" + (types == null ? "tree update" : types) + "). The text and field values were not captured. This is temporal evidence, not proof that the action caused every change.";
                if (existing == null) {
                    existing = recordInteractiveEvent("dom_mutation", "Page interface changed after your action", detail, "observed", "Android WebView DOM monitor", latestPageUrl);
                    if (existing != null) {
                        try { existing.put("action_id", actionId); existing.put("mutation_count", total); } catch (Exception ignored) { }
                        domEventsByAction.put(actionId, existing);
                    }
                } else {
                    try { existing.put("mutation_count", total); existing.put("detail", detail); } catch (Exception ignored) { }
                }
            }
            @Override public void onConsoleMessage(String level, String source, int line) {
                String actionId = System.currentTimeMillis() - lastUserActionAtMillis <= 10000 ? lastUserActionId : pageLoadCaptureActive ? pageLoadActionId : "";
                if (actionId.isEmpty()) return;
                String safeSource = safeOrigin(source == null ? "" : source);
                String key = actionId + "\t" + (level == null ? "warning" : level);
                JSONObject existing = consoleEventsByAction.get(key);
                if (existing != null) {
                    try {
                        int count = existing.optInt("console_count", 1) + 1;
                        existing.put("console_count", count);
                        existing.put("label", "Browser " + (level == null ? "warning" : level.toLowerCase(Locale.US)) + " after your action (" + count + " messages)");
                    } catch (Exception ignored) { }
                    return;
                }
                String detail = "CSE concept — runtime diagnostics: the browser emitted a " + (level == null ? "warning" : level.toLowerCase(Locale.US)) + " while processing “" + actionLabel(actionId, "the page action") + "”. Console text is omitted to avoid capturing secrets; only the source origin and line are retained. Temporal association is not proof of causation.";
                JSONObject console = recordInteractiveEvent("console", "Browser " + (level == null ? "warning" : level.toLowerCase(Locale.US)) + " after your action", detail + " Source: " + (safeSource.isEmpty() ? "unavailable" : safeSource) + "; line " + Math.max(0, line) + ".", "observed", safeSource.isEmpty() ? "Website console" : safeSource, latestPageUrl);
                if (console != null) {
                    try { console.put("action_id", actionId); console.put("console_count", 1); } catch (Exception ignored) { }
                    consoleEventsByAction.put(key, console);
                }
            }
            @Override public void onPageError(String visitedUrl, String message) {
                JSONObject error = recordInteractiveEvent("api_error", "Page load error after navigation", "CSE concept — client/server error handling: the browser reported " + (message == null ? "a page load error." : message) + " This indicates a failed load, not necessarily a defect in the website's application logic.", "observed", "Android WebView", safeOrigin(visitedUrl));
                if (error != null && !pageLoadActionId.isEmpty()) try { error.put("action_id", pageLoadActionId); } catch (Exception ignored) { }
            }
            @Override public void onReturnToReport() {
                finalizeInteractiveInspection();
            }
        });
        rootView.addView(browserOverlay, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void saveNetworkEvent(String requestId, String method, String origin, String actionId) {
        if (resultDelivered || browserFinalizing || actionId == null || actionId.isEmpty()) return;
        try {
            String key = actionId + "\t" + method + "\t" + origin;
            JSONObject event = networkEventsByAction.get(key);
            if (event != null) {
                int count = event.optInt("request_count", 1) + 1;
                event.put("request_count", count);
                event.put("label", method + " request → " + origin + " (" + count + " observed)");
                return;
            }
            int perActionCount = 0;
            for (String existingKey : networkEventsByAction.keySet()) if (existingKey.startsWith(actionId + "\t")) perActionCount++;
            if (perActionCount >= 12 || interactionEvents.size() >= 350) return;

            String action = actionLabel(actionId, "the page navigation");
            String detail = "CSE concept — client/server architecture and HTTP: after “" + action + "”, the WebView observed a " + method + " request to this origin. "
                    + "This is a time-based association, not proof of causation. Path, query, headers, payload, response body and response status are not captured.";
            event = recordInteractiveEvent("network_request", method + " request → " + origin, detail, "observed", "Android WebView — origin only", origin);
            if (event != null) {
                event.put("request_id", requestId);
                event.put("request_count", 1);
                event.put("method", method);
                event.put("action_id", actionId);
                networkEventsByAction.put(key, event);
            }
        } catch (Exception ignored) { }
    }

    private void recordPageSnapshot(JSONObject page) {
        if (page == null || resultDelivered) return;
        try {
            String pageUrl = safeOrigin(page.optString("url", latestPageUrl));
            if (!pageUrl.isEmpty()) latestPageUrl = pageUrl;
            page.put("url", latestPageUrl);
            page.put("cookies", cookieNames(page.optString("cookies", "")));
            latestPageSnapshot = new JSONObject(page.toString());
            JSONArray forms = page.optJSONArray("forms");
            JSONArray links = page.optJSONArray("links");
            JSONArray buttons = page.optJSONArray("buttons");
            JSONArray tagCounts = page.optJSONArray("tagCounts");
            StringBuilder detail = new StringBuilder("CSE concept — DOM tree and client-side rendering: the browser represents this page as nested elements and controls. This snapshot summarizes structure, not full source code.\nURL: ").append(latestPageUrl)
                    .append("\nTitle: ").append(page.optString("title", "(untitled page)"))
                    .append("\nDOM structure: ").append(page.optInt("domElements", 0)).append(" elements; common tags: ").append(tagCounts == null ? "not available" : join(tagCounts, ", "))
                    .append("; ").append(links == null ? 0 : links.length()).append(" policy/legal links, ")
                    .append(forms == null ? 0 : forms.length()).append(" form controls, ")
                    .append(buttons == null ? 0 : buttons.length()).append(" consent-related controls.");
            if (forms != null && forms.length() > 0) {
                detail.append("\nForm metadata only: ");
                for (int i = 0; i < forms.length() && i < 12; i++) {
                    JSONObject field = forms.optJSONObject(i);
                    if (field == null) continue;
                    if (i > 0) detail.append("; ");
                    detail.append(firstNonEmpty(field.optString("label", ""), field.optString("name", ""), field.optString("id", ""), field.optString("type", "field")))
                            .append(" (").append(classifyField(field)).append(")");
                }
            }
            detail.append("\nFull page text, input values and cookie values are excluded; JavaScript-readable cookie names only are retained.");
            String key = latestPageUrl;
            JSONObject existing = pageSnapshotEvents.get(key);
            if (existing == null) {
                existing = recordInteractiveEvent("page_snapshot", "DOM structure: " + page.optString("title", "(untitled page)"), detail.toString(), "observed", "Android WebView DOM snapshot", latestPageUrl);
                if (existing != null) {
                    if (!pageLoadActionId.isEmpty()) existing.put("action_id", pageLoadActionId);
                    pageSnapshotEvents.put(key, existing);
                }
            } else {
                existing.put("detail", detail.toString());
            }
        } catch (Exception ignored) { }
    }

    private JSONObject recordInteractiveEvent(String type, String label, String detail, String evidence, String source, String url) {
        if (resultDelivered || interactionEvents.size() >= 500) return null;
        try {
            JSONObject event = new JSONObject();
            event.put("id", "px_interaction_" + System.nanoTime() + "_" + interactionEvents.size());
            event.put("type", type);
            event.put("label", label == null ? type : label.substring(0, Math.min(label.length(), 180)));
            event.put("detail", detail == null ? "" : detail.substring(0, Math.min(detail.length(), 1600)));
            event.put("time", timestampUtc());
            event.put("evidence", evidence == null ? "observed" : evidence);
            event.put("source", source == null ? "Android WebView" : source.substring(0, Math.min(source.length(), 240)));
            if (url != null && !url.isEmpty()) event.put("url", safeOrigin(url));
            interactionEvents.add(event);
            return event;
        } catch (Exception ignored) { return null; }
    }

    private String actionLabel(String actionId, String fallback) {
        String label = actionLabels.get(actionId);
        return label == null || label.isEmpty() ? fallback : label;
    }

    private void finalizeInteractiveInspection() {
        if (browserOverlay == null || browserFinalizing || resultDelivered) return;
        browserFinalizing = true;
        InteractiveBrowserView current = browserOverlay;
        current.captureCurrentPage(new InteractiveBrowserView.SnapshotCallback() {
            @Override public void onSnapshot(JSONObject page) {
                recordPageSnapshot(page);
                completeInteractiveInspection();
            }
            @Override public void onError(Exception error) {
                recordInteractiveEvent("page_snapshot", "Final page snapshot unavailable", "The report uses the most recent page snapshot captured before Report was tapped; the latest DOM snapshot could not be read.", "inferred", "Android WebView DOM snapshot", latestPageUrl);
                completeInteractiveInspection();
            }
        });
        handler.postDelayed(() -> {
            if (!resultDelivered && browserFinalizing) {
                recordInteractiveEvent("page_snapshot", "Final page snapshot unavailable", "The report uses the most recent page snapshot captured before Report was tapped; the latest DOM snapshot did not finish in time.", "inferred", "Android WebView DOM snapshot", latestPageUrl);
                completeInteractiveInspection();
            }
        }, 3000);
    }

    private void completeInteractiveInspection() {
        if (resultDelivered) return;
        resultDelivered = true;
        String id = activeSessionId;
        activeSessionId = "";
        try {
            JSONObject scan = new JSONObject();
            JSONObject page = latestPageSnapshot == null ? new JSONObject() : new JSONObject(latestPageSnapshot.toString());
            if (page.optString("url", "").isEmpty()) page.put("url", latestPageUrl);
            scan.put("page", page);
            scan.put("scanUrl", initialScanUrl.isEmpty() ? latestPageUrl : safeOrigin(initialScanUrl));
            JSONArray events = new JSONArray();
            for (JSONObject event : interactionEvents) events.put(event);
            scan.put("events", events);
            if (!id.isEmpty()) {
                for (int i = 0; i < events.length(); i++) {
                    JSONObject event = events.getJSONObject(i);
                    String status = i == events.length() - 1 ? "completed" : "recording";
                    String script = "if(window.__dgUpdateLocalSession){window.__dgUpdateLocalSession(" + JSONObject.quote(id) + "," + JSONObject.quote(event.toString()) + "," + JSONObject.quote(status) + ");}";
                    appView.evaluateJavascript(script, null);
                }
            } else {
                JSONObject legacy = new JSONObject(scan.toString());
                legacy.put("events", events);
                appView.evaluateJavascript("if(window.onNativeScan){window.onNativeScan(" + JSONObject.quote(legacy.toString()) + ");}", null);
            }
        } catch (Exception e) {
            sendSessionError(id, "Could not format inspection evidence: " + safeMessage(e));
        }
        closeBrowserOverlay();
    }

    private void closeBrowserOverlay() {
        if (browserOverlay != null) {
            InteractiveBrowserView old = browserOverlay;
            browserOverlay = null;
            if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
            old.dispose();
        }
        if (appView != null) appView.setVisibility(View.VISIBLE);
        browserFinalizing = false;
        latestPageSnapshot = new JSONObject();
        initialScanUrl = "";
        latestPageUrl = "";
        pageLoadActionId = "";
        pageLoadCaptureActive = false;
        lastUserActionId = "";
        lastUserActionAtMillis = 0;
        interactionEvents.clear();
        networkEventsByAction.clear();
        domEventsByAction.clear();
        pageSnapshotEvents.clear();
        consoleEventsByAction.clear();
        actionLabels.clear();
    }

    private void fail(String message) {
        handler.post(() -> {
            if (resultDelivered) return;
            resultDelivered = true;
            scanGeneration++;
            String id = activeSessionId;
            activeSessionId = "";
            if (!id.isEmpty()) sendSessionError(id, message);
            else if (appView != null) appView.evaluateJavascript("if(window.onNativeScanError){window.onNativeScanError(" + JSONObject.quote(message) + ");}", null);
            closeBrowserOverlay();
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

    private JSONArray buildPrivacyEvents(JSONObject scan) throws Exception {
        JSONArray events = new JSONArray();
        JSONObject page = scan.optJSONObject("page");
        JSONObject policy = scan.optJSONObject("policy");
        if (page == null) page = new JSONObject();
        String url = scan.optString("scanUrl", page.optString("url", ""));
        String title = page.optString("title", "(untitled page)");
        addEvent(events, "user_action", "Website inspected: " + title, "Interactive on-device browser inspection completed. Start URL: " + url + ". Forms were not submitted and consent buttons were not activated by the app.", "observed", url);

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
            addEvent(events, "user_action", "Policy text not analyzed", "Interactive mode does not fetch or interpret policy text in the background. The user can navigate to a privacy page in the in-app browser; its bounded DOM structure is captured like other visited pages.", "inferred", url);
        }

        StringBuilder comparison = new StringBuilder("Interactive browsing evidence only. ");
        comparison.append("The capture can include multiple user-visited websites, so a single-site privacy score or declared/observed comparison is intentionally not calculated. ");
        comparison.append("Network origins, DOM snapshots and warnings are observations; they do not by themselves prove collection, purpose, or policy violation.");
        addEvent(events, "api_response", "Interactive evidence — no aggregate score", comparison.toString(), "inferred", url);
        addEvent(events, "user_action", "Interactive capture limitations", "Visits are user-directed. The app does not submit forms or consent controls, capture form/cookie values, inspect encrypted payloads, or expose full cookie attributes (Secure, HttpOnly, SameSite, expiry). Captured evidence remains on this device.", "observed", "on-device scanner");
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

    private String safeOrigin(String address) {
        try {
            URL url = new URL(address);
            String host = url.getHost();
            if (host.indexOf(':') >= 0 && !host.startsWith("[")) host = "[" + host + "]";
            String port = url.getPort() == -1 ? "" : ":" + url.getPort();
            return url.getProtocol().toLowerCase(Locale.US) + "://" + host + port;
        } catch (Exception e) { return ""; }
    }

    private boolean isPublicHost(String host) {
        return WebsiteAddress.isPublicHost(host);
    }

    private WebResourceResponse blockedResponse() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", java.util.Collections.singletonMap("Access-Control-Allow-Origin", "*"), new ByteArrayInputStream("blocked by Dependency Ghost local security checks".getBytes(StandardCharsets.UTF_8)));
    }

    private String timestampUtc() {
        java.text.SimpleDateFormat format = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return format.format(new java.util.Date());
    }
    private String safeMessage(Exception e) { String m=e.getMessage(); return m == null ? e.getClass().getSimpleName() : m; }
    @Override protected void onDestroy() {
        scanGeneration++;
        resultDelivered = true;
        handler.removeCallbacksAndMessages(null);
        if (android.os.Build.VERSION.SDK_INT >= 33 && backInvokedCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backInvokedCallback);
            backInvokedCallback = null;
        }
        if (browserOverlay != null) {
            InteractiveBrowserView old = browserOverlay;
            browserOverlay = null;
            if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
            old.dispose();
        }
        if (appView != null) {
            appView.stopLoading();
            appView.removeJavascriptInterface("DependencyGhostApp");
            appView.removeJavascriptInterface("PrivacyXRay");
            appView.setWebChromeClient(null);
            appView.setWebViewClient(null);
            appView.destroy();
            appView = null;
        }
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        if (!navigateBackInApp()) super.onBackPressed();
    }
}
