import { staffApi, type HelpArticle, type SaveArticle } from '@ride/api';
import { Button, Dialog, Field, formatDateTime, Notice, Title, useZodForm } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useMemo, useState } from 'react';
import { z } from 'zod';
import { Badge } from '../parts';
import { ChoiceFilter, DataTable, Filters, SearchFilter, type Column } from '../table';

const AUDIENCE: Record<HelpArticle['audience'], string> = { RIDER: 'Riders', DRIVER: 'Drivers', EVERYONE: 'Everyone' };
const NEW: SaveArticle = { title: '', body: '', audience: 'EVERYONE', published: false };

export function ArticlesPage() {
  const [editing, setEditing] = useState<HelpArticle | 'new' | null>(null);
  const columns = useMemo((): Column<HelpArticle>[] => [
    { id: 'title', header: 'Question', sortable: true, cell: (a) => <span className="block max-w-md min-w-52 break-words whitespace-normal">{a.title}</span> },
    { id: 'audience', header: 'For', cell: (a) => AUDIENCE[a.audience] },
    { id: 'published', header: 'State', cell: (a) => <Badge tone={a.published ? 'good' : 'quiet'}>{a.published ? 'Published' : 'Draft'}</Badge> },
    { id: 'updatedAt', header: 'Changed', sortable: true, cell: (a) => `${formatDateTime(a.updatedAt)}${a.changedBy ? `, staff ${a.changedBy}` : ''}` },
    { id: 'actions', header: 'Action', cell: (a) => <Button kind="quiet" onClick={() => setEditing(a)}>Edit</Button> },
  ], []);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Title>Help articles</Title><Button onClick={() => setEditing('new')}>New article</Button></div>
      <p className="text-muted">Riders and drivers read them on the help page. The assistant answers from the published ones.</p>
      <Filters>
        <SearchFilter hint="Words in the article" />
        <ChoiceFilter name="audience" label="For" options={AUDIENCE} />
        <ChoiceFilter name="published" label="State" options={{ true: 'Published', false: 'Draft' }} />
      </Filters>
      <DataTable name="articles" source={staffApi.support.articles} columns={columns} rowKey={(a) => a.id} empty="No articles match" defaults={{ sort: 'title' }} />
      {editing && <Edit article={editing === 'new' ? null : editing} close={() => setEditing(null)} />}
    </>
  );
}

const schema = z.object({
  title: z.string().trim().min(1, 'Enter a question').max(150),
  body: z.string().trim().min(1, 'Enter an answer').max(4000),
  audience: z.enum(['RIDER', 'DRIVER', 'EVERYONE']),
  published: z.boolean(),
});

function Edit({ article, close }: { article: HelpArticle | null; close: () => void }) {
  const queries = useQueryClient();
  const id = useId();
  const { form, field, submit, busy, formError } = useZodForm<SaveArticle>(schema, article ? { title: article.title, body: article.body, audience: article.audience, published: article.published } : NEW);
  const { error, ...body } = field('body');
  return (
    <Dialog title={article ? 'Edit article' : 'New article'} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async (values) => {
        await staffApi.support.saveArticle(article?.id ?? null, values);
        await queries.invalidateQueries({ queryKey: ['articles'] });
        close();
      })}>
        <Field label="Question" {...field('title')} />
        <div>
          <label htmlFor={id} className="mb-1 block font-medium">Answer</label>
          <textarea id={id} rows={8} aria-invalid={!!error} className="w-full rounded-lg border border-line bg-card p-3 aria-invalid:border-danger" {...body} />
          {error && <p className="mt-1 text-sm text-danger">{error}</p>}
        </div>
        <Field label="For" {...(field('audience') as object)}>{Object.entries(AUDIENCE).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</Field>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" {...form.register('published')} /> Published</label>
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>Save</Button>
          <Button kind="secondary" onClick={close}>Close</Button>
        </div>
      </form>
    </Dialog>
  );
}
