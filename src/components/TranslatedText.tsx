import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { useDynamicText } from '../hooks/useDynamicTranslate';

interface TranslatedTextProps {
  text?: string | null;
  className?: string;
  as?: 'span' | 'p' | 'div';
  fallback?: string;
}

export function TranslatedText({ text, className, as = 'span', fallback = '' }: TranslatedTextProps) {
  const { language } = useLanguage();
  const translated = useDynamicText(text ?? fallback, language);
  const Tag = as;
  return <Tag className={className}>{translated}</Tag>;
}
