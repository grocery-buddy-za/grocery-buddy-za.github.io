import {useCallback, useEffect, useRef, useState} from 'react';
import {parseShoppingList, type ListItem} from '../lib/voiceListParser';
import {
  getSpeechRecognitionCtor,
  VoiceRecognitionController,
} from '../lib/voiceRecognition';
import type {IndexedProduct} from '../types/grocery';

export function useBuddyVoice(
  catalogue: IndexedProduct[],
  step: 'welcome' | 'build' | 'results'
) {
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceLiveTranscript, setVoiceLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceConfirmOpen, setVoiceConfirmOpen] = useState(false);
  const [voiceConfirmItems, setVoiceConfirmItems] = useState<ListItem[]>([]);
  const [isVoiceSupported] = useState<boolean>(() =>
    Boolean(getSpeechRecognitionCtor())
  );

  const voiceControllerRef = useRef<VoiceRecognitionController | null>(null);
  const voiceModeRef = useRef<'fresh' | 'append'>('fresh');
  const catalogueRef = useRef(catalogue);
  catalogueRef.current = catalogue;

  useEffect(() => {
    return () => {
      voiceControllerRef.current?.release();
      voiceControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (step !== 'build' && voiceControllerRef.current?.active) {
      voiceControllerRef.current.stop();
    }
  }, [step]);

  const ensureVoiceController = useCallback(() => {
    if (!voiceControllerRef.current) {
      voiceControllerRef.current = new VoiceRecognitionController({
        onStart: () => {
          setIsVoiceListening(true);
          setVoiceError(null);
          setVoiceLiveTranscript('');
        },
        onPartialResult: (partial) => setVoiceLiveTranscript(partial),
        onFinalTranscript: (transcript) => {
          const parsed = parseShoppingList(transcript, catalogueRef.current);
          if (parsed.length === 0) {
            setVoiceError(
              `Didn't catch any grocery items in "${transcript}". Please try again or type your items.`
            );
            return;
          }
          setVoiceError(null);
          if (voiceModeRef.current === 'append') {
            setVoiceConfirmItems((prev) => [...prev, ...parsed]);
          } else {
            setVoiceConfirmItems(parsed);
          }
          setVoiceConfirmOpen(true);
        },
        onError: (_code, friendlyMessage) => {
          setIsVoiceListening(false);
          setVoiceLiveTranscript('');
          setVoiceError(friendlyMessage);
        },
        onEnd: () => {
          setIsVoiceListening(false);
          setVoiceLiveTranscript('');
        },
      });
    }
    return voiceControllerRef.current;
  }, []);

  const startFreshVoice = useCallback(() => {
    voiceModeRef.current = 'fresh';
    setVoiceError(null);
    ensureVoiceController().start();
  }, [ensureVoiceController]);

  const handleToggleVoiceListening = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active || isVoiceListening) {
      controller.stop();
      return;
    }
    voiceModeRef.current = 'fresh';
    setVoiceError(null);
    controller.start();
  }, [ensureVoiceController, isVoiceListening]);

  const handleVoiceTryAgain = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active) controller.stop();
    setVoiceConfirmOpen(false);
    setVoiceConfirmItems([]);
    setVoiceError(null);
    voiceModeRef.current = 'fresh';
    controller.start();
  }, [ensureVoiceController]);

  const handleVoiceSpeakMore = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active) {
      controller.stop();
      return;
    }
    setVoiceError(null);
    voiceModeRef.current = 'append';
    controller.start();
  }, [ensureVoiceController]);

  const handleStopVoice = useCallback(() => {
    voiceControllerRef.current?.stop();
  }, []);

  const closeVoiceDialog = useCallback(() => {
    if (voiceControllerRef.current?.active) {
      voiceControllerRef.current.stop();
    }
    setVoiceConfirmOpen(false);
    setVoiceError(null);
  }, []);

  const resetVoiceConfirm = useCallback(() => {
    setVoiceConfirmOpen(false);
    setVoiceConfirmItems([]);
    setVoiceError(null);
  }, []);

  return {
    isVoiceSupported,
    isVoiceListening,
    voiceLiveTranscript,
    voiceError,
    setVoiceError,
    voiceConfirmOpen,
    voiceConfirmItems,
    setVoiceConfirmItems,
    startFreshVoice,
    handleToggleVoiceListening,
    handleVoiceTryAgain,
    handleVoiceSpeakMore,
    handleStopVoice,
    closeVoiceDialog,
    resetVoiceConfirm,
  };
}
