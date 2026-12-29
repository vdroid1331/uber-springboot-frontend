import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError } from '@ride/api';
import { t } from '@ride/i18n';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { z } from 'zod';

/** With the country code. Spaces and dashes do not matter. */
export const phoneNumber = z.string().transform((n) => n.replace(/[\s-]/g, '')).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, t('Start with the country code, like +919876543210')));

/**
 * A form that is checked with a schema before it is sent. What the server does not accept appears next to the field,
 * or as {@code formError} when it is not about one field.
 */
export function useZodForm<T extends FieldValues>(schema: z.ZodType<T, T>, defaultValues: DefaultValues<T>) {
  const form = useForm<T>({ resolver: zodResolver(schema), defaultValues });
  const { errors, isSubmitting } = form.formState;
  return {
    form,
    busy: isSubmitting,
    formError: errors.root?.message,
    field: (name: Path<T>) => ({ ...form.register(name), error: form.getFieldState(name, form.formState).error?.message }),
    submit: (send: (values: T) => Promise<unknown>) =>
      form.handleSubmit(async (values) => {
        try {
          await send(values);
        } catch (error) {
          const fields = error instanceof ApiError ? Object.entries(error.errors) : [];
          const known = fields.filter(([name]) => name in values);
          for (const [name, message] of known) form.setError(name as Path<T>, { message });
          if (!known.length) form.setError('root', { message: error instanceof ApiError ? error.message : t('Something went wrong. Please try again.') });
        }
      }),
  };
}
