import { useId, useState, type FormEvent } from 'react';
import { Icon } from '../ui';

/**
 * One field + one button. The placeholder says what to do; the button says what
 * happens. No extra label above it, because the page heading already names it.
 */
export function InlineAdd({
  placeholder,
  button,
  missing,
  label,
  onAdd,
}: {
  placeholder: string;
  button: string;
  missing: string;
  /** Read by screen readers only. */
  label: string;
  onAdd: (value: string) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const errId = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setError(true);
      return;
    }
    onAdd(value);
    setValue('');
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
        <button type="submit" className="btn btn-primary">
          <Icon name="plus" /> {button}
        </button>
      </div>
      {error && (
        <p className="error" id={errId}>
          {missing}
        </p>
      )}
    </form>
  );
}
