package com.rajibroy.sfxstudio;

import android.Manifest;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "NativeDownloads",
    permissions = { @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }) }
)
public class NativeDownloadsPlugin extends Plugin {
    private static final ExecutorService IO_EXECUTOR = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void saveFile(PluginCall call) {
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64 = call.getString("base64");
        if (filename == null || filename.trim().isEmpty() || base64 == null) {
            call.reject("A filename and file contents are required.");
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermissionResult");
            return;
        }
        writeFile(call, filename, mimeType, base64);
    }

    @PermissionCallback
    private void storagePermissionResult(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("Storage permission was denied. Allow file access and retry the export.");
            return;
        }
        writeFile(call, call.getString("filename"), call.getString("mimeType", "application/octet-stream"), call.getString("base64"));
    }

    private void writeFile(PluginCall call, String requestedName, String mimeType, String base64) {
        IO_EXECUTOR.execute(() -> {
            Uri insertedUri = null;
            try {
                String filename = new File(requestedName).getName().replaceAll("[^A-Za-z0-9._-]", "_");
                if (filename.isEmpty() || filename.equals(".") || filename.equals("..")) {
                    throw new IllegalArgumentException("The export filename is invalid.");
                }
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String savedPath;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Mouth to SFX");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    insertedUri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (insertedUri == null) throw new IllegalStateException("Android could not create the export in Downloads.");
                    try (OutputStream output = getContext().getContentResolver().openOutputStream(insertedUri, "w")) {
                        if (output == null) throw new IllegalStateException("Android could not open the export file.");
                        output.write(bytes);
                        output.flush();
                    }
                    ContentValues ready = new ContentValues();
                    ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContext().getContentResolver().update(insertedUri, ready, null, null);
                    savedPath = "Downloads/Mouth to SFX/" + filename;
                } else {
                    File directory = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Mouth to SFX");
                    if (!directory.exists() && !directory.mkdirs()) throw new IllegalStateException("Android could not create the Downloads/Mouth to SFX folder.");
                    File destination = new File(directory, filename);
                    try (FileOutputStream output = new FileOutputStream(destination)) {
                        output.write(bytes);
                        output.flush();
                    }
                    savedPath = destination.getAbsolutePath();
                }
                JSObject result = new JSObject();
                result.put("path", savedPath);
                call.resolve(result);
            } catch (Exception error) {
                if (insertedUri != null) {
                    try { getContext().getContentResolver().delete(insertedUri, null, null); } catch (Exception ignored) { }
                }
                String message = error.getMessage() == null ? "Android could not save the export." : error.getMessage();
                call.reject(message, error);
            }
        });
    }
}
