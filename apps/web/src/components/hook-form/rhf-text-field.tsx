import { cn } from '@/utils/shadcn';
import { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import { Input } from '../ui/input';
import { Label } from '../ui/label';

type Props = ComponentProps<'input'> & {
  name: string;
  label?: string;
  /** Shown under the field when there is no error, e.g. password rules. */
  helperText?: string;
};

export const RHFTextField = ({
  name,
  type,
  label,
  helperText,
  ...other
}: Props) => {
  const { control } = useFormContext();
  const id = other.id ?? name;
  const messageId = `${id}-message`;

  return (
    <div className="grid gap-3">
      {label && (
        <Label htmlFor={id}>
          {label} {other.required ? '*' : ''}
        </Label>
      )}
      <Controller
        name={name}
        control={control}
        render={({ field, fieldState: { error } }) => (
          <>
            <Input
              {...field}
              type={type}
              value={
                type === 'number'
                  ? field.value === undefined ||
                    field.value === null ||
                    field.value === ''
                    ? ''
                    : field.value
                  : field.value === undefined || field.value === null
                    ? ''
                    : field.value
              }
              onChange={(event) => {
                const value = event.target.value;
                let inserted;

                if (type === 'number') {
                  if (value === '' || value === null || value === undefined) {
                    inserted = '';
                  } else {
                    const numValue = Number(value);
                    inserted = Number.isNaN(numValue) ? '' : numValue;
                  }
                } else {
                  inserted = value;
                }

                field.onChange(inserted);
              }}
              {...other}
              id={id}
              aria-invalid={error ? true : undefined}
              aria-describedby={
                error?.message || helperText ? messageId : undefined
              }
              className={cn(other.className, error && 'border-red-500')}
            />
            {error?.message ? (
              <p id={messageId} className="text-sm text-destructive">
                {error.message}
              </p>
            ) : (
              helperText && (
                <p id={messageId} className="text-sm text-muted-foreground">
                  {helperText}
                </p>
              )
            )}
          </>
        )}
      />
    </div>
  );
};
