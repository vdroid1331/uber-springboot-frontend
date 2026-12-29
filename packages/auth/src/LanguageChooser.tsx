import { api, type Account } from '@ride/api';
import { chooseLanguage, language, LANGUAGES, t, type Language } from '@ride/i18n';
import { Field } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { ME } from './session';

/** Loads the app again in the other language. Emails and messages change with it. */
export function LanguageChooser() {
  const queries = useQueryClient();
  const choose = async (wanted: Language) => {
    // The app changes even if the server cannot be reached, and tells it again after the next sign-in
    if (queries.getQueryData<Account>(ME)) await api.auth.setLanguage(wanted).catch(() => null);
    chooseLanguage(wanted);
  };
  return (
    <Field label={t('Language')} value={language as never} onChange={(e) => void choose(e.target.value as Language)}>
      {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </Field>
  );
}
