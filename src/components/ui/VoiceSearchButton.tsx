import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Linking, Platform, Pressable, StyleSheet, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { Button } from "./Button";
import { BottomSheet } from "./WorkflowComponents";
import { Icon } from "./Icon";
import { darkColors, radius, spacing, typography } from "../../theme";

export type VoiceSearchState = {
  listening: boolean;
  message?: string;
  canOpenSettings?: boolean;
};

type VoiceSearchButtonProps = {
  onInterimResult: (text: string) => void;
  onFinalResult: (text: string) => void;
  onStateChange?: (state: VoiceSearchState) => void;
  variant?: "default" | "inline";
};

const idleState: VoiceSearchState = { listening: false };

export function VoiceSearchButton({ onInterimResult, onFinalResult, onStateChange, variant = "default" }: VoiceSearchButtonProps) {
  const [voiceState, setVoiceState] = useState(idleState);
  const [explanationVisible, setExplanationVisible] = useState(false);
  const [permissionRequested, setPermissionRequested] = useState(false);
  const [pulse] = useState(() => new Animated.Value(1));
  const listeningRef = useRef(false);
  const speechReceivedRef = useRef(false);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopForLifecycleRef = useRef(false);
  const focusedRef = useRef(false);

  const publishState = useCallback((state: VoiceSearchState) => {
    setVoiceState(state);
    onStateChange?.(state);
    const announcement = state.listening ? "Listening. Say a store name." : state.message;
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [onStateChange]);

  const clearMaxDurationTimer = useCallback(() => {
    if (maxDurationTimerRef.current) clearTimeout(maxDurationTimerRef.current);
    maxDurationTimerRef.current = null;
  }, []);

  const resetListening = useCallback((state: VoiceSearchState = idleState) => {
    listeningRef.current = false;
    clearMaxDurationTimer();
    publishState(state);
  }, [clearMaxDurationTimer, publishState]);

  const abortForLifecycle = useCallback(() => {
    if (!listeningRef.current) return;
    stopForLifecycleRef.current = true;
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // The native service may already have stopped.
    }
    resetListening();
  }, [resetListening]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    return () => {
      focusedRef.current = false;
      abortForLifecycle();
    };
  }, [abortForLifecycle]));

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") abortForLifecycle();
    });
    return () => {
      subscription.remove();
      clearMaxDurationTimer();
    };
  }, [abortForLifecycle, clearMaxDurationTimer]);

  useEffect(() => {
    if (!voiceState.listening) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: spacing.voiceSearchPulseScale, duration: spacing.voiceSearchPulseDurationMs, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: spacing.voiceSearchPulseDurationMs, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [pulse, voiceState.listening]);

  useSpeechRecognitionEvent("start", () => {
    stopForLifecycleRef.current = false;
    publishState({ listening: true });
  });

  useSpeechRecognitionEvent("result", (event) => {
    const result = event.results[event.results.length - 1]?.transcript?.trim();
    if (!result) return;
    speechReceivedRef.current = true;
    if (event.isFinal) onFinalResult(result);
    else onInterimResult(result);
  });

  useSpeechRecognitionEvent("nomatch", () => {
    if (!speechReceivedRef.current) publishState({ listening: false, message: "No speech detected. Try again." });
  });

  useSpeechRecognitionEvent("error", (event) => {
    if (stopForLifecycleRef.current || event.error === "aborted") {
      stopForLifecycleRef.current = false;
      resetListening();
      return;
    }
    if (event.error === "no-speech" || event.error === "speech-timeout") {
      resetListening({ listening: false, message: "No speech detected. Try again." });
      return;
    }
    if (event.error === "not-allowed") {
      setPermissionRequested(true);
      resetListening({ listening: false, message: "Microphone permission denied. Allow microphone and speech recognition in Settings.", canOpenSettings: true });
      return;
    }
    if (event.error === "network") {
      resetListening({ listening: false, message: "Voice search needs a connection. Check your connection and try again." });
      return;
    }
    if (event.error === "service-not-allowed" || event.error === "language-not-supported") {
      resetListening({ listening: false, message: "Speech recognition is unavailable on this device." });
      return;
    }
    resetListening({ listening: false, message: "Voice search could not start. Try again." });
  });

  useSpeechRecognitionEvent("end", () => {
    if (stopForLifecycleRef.current) {
      stopForLifecycleRef.current = false;
      resetListening();
      return;
    }
    if (listeningRef.current && !speechReceivedRef.current) {
      resetListening({ listening: false, message: "No speech detected. Try again." });
      return;
    }
    if (listeningRef.current) resetListening();
  });

  const startRecognition = useCallback(async () => {
    if (!focusedRef.current || AppState.currentState !== "active") return;
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      resetListening({ listening: false, message: "Speech recognition is unavailable on this device." });
      return;
    }
    const permission = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    if (!permission.granted) {
      resetListening({ listening: false, message: "Microphone permission denied. Allow microphone and speech recognition in Settings.", canOpenSettings: true });
      return;
    }

    let locale = "en-US";
    try {
      const supported = await ExpoSpeechRecognitionModule.getSupportedLocales({});
      if (supported.locales.some((item) => item.toLowerCase() === "en-ng")) locale = "en-NG";
    } catch {
      // Use the requested fallback locale when the service cannot list locales.
    }
    if (!focusedRef.current || AppState.currentState !== "active") return;

    speechReceivedRef.current = false;
    stopForLifecycleRef.current = false;
    listeningRef.current = true;
    publishState({ listening: true });
    maxDurationTimerRef.current = setTimeout(() => {
      if (!listeningRef.current) return;
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        resetListening({ listening: false, message: "Voice search could not finish. Try again." });
      }
    }, spacing.voiceSearchMaxDurationMs);
    try {
      ExpoSpeechRecognitionModule.start({
        lang: locale,
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
        ...(Platform.OS === "android" ? {
          androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: spacing.voiceSearchSilenceDurationMs },
        } : {}),
      });
    } catch {
      resetListening({ listening: false, message: "Speech recognition is unavailable on this device." });
    }
  }, [publishState, resetListening]);

  const requestPermissionAndStart = async () => {
    setExplanationVisible(false);
    setPermissionRequested(true);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        resetListening({ listening: false, message: "Microphone permission denied. Allow microphone and speech recognition in Settings.", canOpenSettings: true });
        return;
      }
      await startRecognition();
    } catch {
      resetListening({ listening: false, message: "Microphone permission could not be checked. Try again in Settings." , canOpenSettings: true });
    }
  };

  const onPress = async () => {
    if (listeningRef.current) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        resetListening({ listening: false, message: "Voice search could not stop. Try again." });
      }
      return;
    }
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        resetListening({ listening: false, message: "Speech recognition is unavailable on this device." });
        return;
      }
      if (!permissionRequested) {
        setExplanationVisible(true);
        return;
      }
      await startRecognition();
    } catch {
      resetListening({ listening: false, message: "Speech recognition is unavailable on this device." });
    }
  };

  return <>
    <Pressable
      accessibilityLabel="Search by voice"
      accessibilityRole="button"
      accessibilityState={{ busy: voiceState.listening, selected: voiceState.listening }}
      onPress={() => void onPress()}
      style={({ pressed }) => [variant === "inline" ? styles.inlineButton : styles.button, variant !== "inline" && pressed && styles.pressed]}
    >
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Icon color={voiceState.listening ? darkColors.white : darkColors.mutedText} name="mic" size={variant === "inline" ? spacing.md : spacing.lg} />
      </Animated.View>
    </Pressable>
    <BottomSheet visible={explanationVisible} title="Search with your voice" onClose={() => setExplanationVisible(false)}>
      <Text style={styles.explanation}>Go-Shopper uses your device’s speech service to turn the store name you say into search text. The audio is not sent to Go-Shopper.</Text>
      <Button title="Continue" onPress={() => void requestPermissionAndStart()} />
    </BottomSheet>
  </>;
}

export async function openVoiceSearchSettings() {
  try {
    await Linking.openSettings();
  } catch {
    // Settings may be unavailable on a platform that does not expose native app settings.
  }
}

const styles = StyleSheet.create({
  button: { width: spacing.voiceSearchButtonSize, height: spacing.voiceSearchButtonSize, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.darkTint },
  inlineButton: { width: spacing.voiceSearchButtonSize, height: spacing.voiceSearchButtonSize, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" },
  pressed: { opacity: 0.78 },
  explanation: { ...typography.storeBody, color: darkColors.text },
});
