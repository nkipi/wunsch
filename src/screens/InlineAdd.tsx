import { useId, useState, type FormEvent } from 'react';
import { Icon, SaveButton, SaveError, useSave } from '../ui';

/**
 * One field + one button. The placeholder says what to do; the button says what
 * happens. No extra label above it, because the page heading already names it.
 */
export function InlineAdd({
  placeholder,
  button,
  busyButton,
  missing,
  label,
  onAdd,
}: {
  placeholder: string;
  button: string;
  /** What the button says while saving: "Creating…". */
  busyButton: string;
  missing: string;
  /** Read by screen readers only. */
  label: string;
  /** Saves the value. The field is cleared only once this has worked. */
  onAdd: (value: string) => Promise<unknown>;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const { busy, failed, save } = useSave();
  const errId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setError(true);
      return;
    }
    if (await save(() => onAdd(value))) setValue('');
  }

  return (
    <form className="inline-add" onSubmit={submit} noValidate>
      <div className="inline-add-row">
        <input
          className="input"
          aria-label={label}
          aria-invalid={error}
          aria-describedby={error ? errId : undefined}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
        />
        <SaveButton type="submit" busy={busy} busyLabel={busyButton}>
          <Icon name="plus" /> {button}
        </SaveButton>
      </div>
      {error && (
        <p className="error" id={errId}>
          {missing}
        </p>
      )}
      {failed && <SaveError />}
    </form>
  );
}
