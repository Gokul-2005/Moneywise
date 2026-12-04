import { useId, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';
import { TextField } from './TextField';

interface Props {
  open: boolean;
  title: string;
  message: ReactNode;
  /** The exact word the user must type, e.g. "DELETE". */
  word: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Destructive action that needs a typed confirmation word (docs/05 Danger Zone). */
export function TypedConfirmDialog(props: Props) {
  return (
    <Modal open={props.open} title={props.title} onClose={props.onCancel}>
      {props.open && <Body {...props} />}
    </Modal>
  );
}

function Body({ message, word, confirmLabel, busy, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState('');
  const hintId = useId();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (typed === word && !busy) onConfirm();
      }}
    >
      <div className="text-text-body">{message}</div>
      <div className="mt-4">
        <TextField
          label={`Type ${word} to confirm`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          aria-describedby={hintId}
        />
        <p id={hintId} className="sr-only">
          The confirm button stays disabled until you type {word} exactly, in capitals.
        </p>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" disabled={typed !== word || busy}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </form>
  );
}
