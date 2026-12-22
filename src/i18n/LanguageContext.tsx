import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Language } from '../../shared/types';
import { translations, type TranslationKey } from './translations';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  tArray: (key: TranslationKey) => readonly string[];
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = 'aquafarm_lang';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'te') return saved;
    } catch {
      // ignore storage issues
    }
    return 'te';
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // ignore storage issues
    }
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  const getValue = (key: TranslationKey): string | readonly string[] => {
    const dict = translations[language] as Record<TranslationKey, string | readonly string[]>;
    const fallback = translations.en as Record<TranslationKey, string | readonly string[]>;
    return dict[key] ?? fallback[key];
  };

  const t = (key: TranslationKey): string => {
    const val = getValue(key);
    return typeof val === 'string' ? val : String(val);
  };

  const tArray = (key: TranslationKey): readonly string[] => {
    const val = getValue(key);
    return Array.isArray(val) ? val : [];
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, tArray }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
