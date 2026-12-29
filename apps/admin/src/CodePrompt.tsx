import { api, onCodeNeeded } from '@ride/api';
import { Button, Dialog, Field, Notice, useZodForm } from '@ride/ui';
import { useEffect, useState } from 'react';
import { z } from 'zod';

/** Asks for a new code when a request needs one, such as a refund or an export. The request then goes on by itself. */
export function CodePrompt() {
  const [answer, setAnswer] = useState<{ give: (right: boolean) => void } | null>(null);
  useEffect(() => {
    onCodeNeeded(() => new Promise((resolve) => setAnswer({ give: resolve })));
    return () => onCodeNeeded(null);
  }, []);
  return answer && <CodeDialog done={(right) => { setAnswer(null); answer.give(right); }} />;
}

function CodeDialog({ done }: { done: (right: boolean) => void }) {
  const { field, submit, busy, formError } = useZodForm(z.object({ code: z.string().trim().min(6, 'Enter the code') }), { code: '' });
  return (
    <Dialog title="Is it still you?" onClose={() => done(false)}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ code }) => { await api.auth.confirmCode(code); done(true); })}>
        <p className="text-muted">This step needs a new code from your authenticator app. It counts for 10 minutes.</p>
        <Field label="Code" autoComplete="one-time-code" {...field('code')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>Continue</Button>
          <Button kind="secondary" onClick={() => done(false)}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
