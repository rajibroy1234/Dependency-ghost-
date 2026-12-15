package com.rajibroy.sfxstudio;

import android.Manifest;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;

@CapacitorPlugin(
    name = "MicrophoneAccess",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class MicrophoneAccessPlugin extends Plugin {
    private static final int CHANNEL_CONFIG = AudioFormat.CHANNEL_IN_MONO;
    private static final int AUDIO_ENCODING = AudioFormat.ENCODING_PCM_16BIT;
    private static final int[] SAMPLE_RATE_CANDIDATES = { 48000, 44100, 32000, 22050, 16000 };
    private static final int MAX_CAPTURE_SECONDS = 8;

    private final Object captureLock = new Object();
    private volatile boolean captureActive = false;
    private AudioRecord audioRecord;
    private Thread captureThread;
    private ByteArrayOutputStream capturedPcm;
    private int activeSampleRate;
    private volatile String captureError;

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            resolvePermission(call);
            return;
        }
        requestPermissionForAlias("microphone", call, "microphonePermissionResult");
    }

    @PermissionCallback
    private void microphonePermissionResult(PluginCall call) {
        resolvePermission(call);
    }

    private void resolvePermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", getPermissionState("microphone") == PermissionState.GRANTED);
        call.resolve(result);
    }

    @PluginMethod
    public void startRecording(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Android microphone permission is not granted.");
            return;
        }
        synchronized (captureLock) {
            if (audioRecord != null) {
                call.reject("A microphone recording is already active.");
                return;
            }
        }

        AudioRecord recorder = createRecorder();
        if (recorder == null) {
            call.reject("Android could not initialize the microphone. Check that no other app is using it.");
            return;
        }

        try {
            recorder.startRecording();
            if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                recorder.release();
                call.reject("Android did not start microphone input.");
                return;
            }
        } catch (SecurityException | IllegalStateException error) {
            recorder.release();
            call.reject("Android could not start microphone input: " + error.getMessage(), error);
            return;
        }

        int sampleRate = recorder.getSampleRate();
        int readSize = Math.max(1024, AudioRecord.getMinBufferSize(sampleRate, CHANNEL_CONFIG, AUDIO_ENCODING) / 2);
        ByteArrayOutputStream pcm = new ByteArrayOutputStream(sampleRate * 2);
        synchronized (captureLock) {
            audioRecord = recorder;
            capturedPcm = pcm;
            captureThread = new Thread(() -> captureLoop(recorder, pcm, readSize, sampleRate), "mouth-to-sfx-audio-record");
            activeSampleRate = sampleRate;
            captureError = null;
            captureActive = true;
            captureThread.start();
        }

        JSObject result = new JSObject();
        result.put("sampleRate", sampleRate);
        call.resolve(result);
    }

    @PluginMethod
    public void stopRecording(PluginCall call) {
        final AudioRecord recorder;
        final Thread worker;
        final ByteArrayOutputStream pcm;
        final int sampleRate;
        synchronized (captureLock) {
            recorder = audioRecord;
            worker = captureThread;
            pcm = capturedPcm;
            sampleRate = activeSampleRate;
            if (recorder == null || pcm == null) {
                call.reject("No Android microphone recording is active.");
                return;
            }
            captureActive = false;
        }

        try {
            recorder.stop();
        } catch (IllegalStateException ignored) {
            // The device may already have stopped the input stream.
        }
        if (worker != null) {
            try {
                worker.join(2000);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }
        recorder.release();

        synchronized (captureLock) {
            if (audioRecord == recorder) {
                audioRecord = null;
                captureThread = null;
                capturedPcm = null;
                activeSampleRate = 0;
            }
        }

        if (worker != null && worker.isAlive()) {
            call.reject("Android microphone capture did not stop cleanly. Close other audio apps and retry.");
            return;
        }
        if (captureError != null) {
            call.reject(captureError);
            return;
        }

        byte[] bytes = pcm.toByteArray();
        if (bytes.length < 2048) {
            call.reject("No audio was captured. Hold the record button a little longer and check the phone microphone.");
            return;
        }
        JSObject result = new JSObject();
        result.put("sampleRate", sampleRate);
        result.put("pcmBase64", Base64.encodeToString(bytes, Base64.NO_WRAP));
        call.resolve(result);
    }

    private AudioRecord createRecorder() {
        for (int sampleRate : SAMPLE_RATE_CANDIDATES) {
            int minBufferBytes = AudioRecord.getMinBufferSize(sampleRate, CHANNEL_CONFIG, AUDIO_ENCODING);
            if (minBufferBytes <= 0) continue;
            int bufferBytes = Math.max(minBufferBytes * 2, sampleRate / 2);
            try {
                AudioRecord candidate = new AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    sampleRate,
                    CHANNEL_CONFIG,
                    AUDIO_ENCODING,
                    bufferBytes
                );
                if (candidate.getState() == AudioRecord.STATE_INITIALIZED) return candidate;
                candidate.release();
            } catch (IllegalArgumentException | SecurityException ignored) {
                // Try the next common Android microphone sample rate.
            }
        }
        return null;
    }

    private void captureLoop(AudioRecord recorder, ByteArrayOutputStream pcm, int readSize, int sampleRate) {
        short[] samples = new short[readSize];
        byte[] bytes = new byte[readSize * 2];
        int maxBytes = sampleRate * 2 * MAX_CAPTURE_SECONDS;
        try {
            while (captureActive && pcm.size() < maxBytes) {
                int count = recorder.read(samples, 0, samples.length, AudioRecord.READ_BLOCKING);
                if (count > 0) {
                    int bytesToWrite = Math.min(count * 2, maxBytes - pcm.size());
                    for (int i = 0; i < bytesToWrite / 2; i++) {
                        short value = samples[i];
                        bytes[i * 2] = (byte) (value & 0xff);
                        bytes[i * 2 + 1] = (byte) ((value >> 8) & 0xff);
                    }
                    pcm.write(bytes, 0, bytesToWrite);
                } else if (count < 0 && captureActive) {
                    captureError = "Android microphone input stopped unexpectedly (AudioRecord " + count + ").";
                    break;
                }
            }
            if (captureActive && pcm.size() >= maxBytes) {
                captureActive = false;
                try { recorder.stop(); } catch (IllegalStateException ignored) { }
            }
        } catch (IllegalStateException error) {
            if (captureActive) captureError = "Android microphone input failed: " + error.getMessage();
        }
    }
}
