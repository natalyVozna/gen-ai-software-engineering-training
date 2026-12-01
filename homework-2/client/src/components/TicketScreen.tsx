import { useCallback } from 'react';
import { getTicket } from '../api';
import { links, navigate } from '../route';
import { useResource } from '../useResource';
import { ErrorMessage } from './common';
import { TicketDetail } from './TicketDetail';
import { TicketForm } from './TicketForm';

interface Props {
  id: string;
  isEditing: boolean;
  onChanged: (message: string) => void;
}

export function TicketScreen({ id, isEditing, onChanged }: Props) {
  const load = useCallback(
    (signal: AbortSignal) => getTicket(id, signal),
    [id],
  );
  const { data: ticket, error, reload, setData } = useResource(load);
  const problem = error && <ErrorMessage error={error} onRetry={reload} />;

  if (!ticket) {
    return (
      problem ?? (
        <p className="placeholder" role="status">
          Loading ticket…
        </p>
      )
    );
  }

  if (isEditing) {
    return (
      <TicketForm
        ticket={ticket}
        onSaved={(saved, message, isCurrent) => {
          setData(saved);
          onChanged(message);
          if (isCurrent) navigate(links.ticket(id));
        }}
      />
    );
  }

  return (
    <>
      {problem}
      <TicketDetail
        ticket={ticket}
        onClassified={(message) => {
          reload();
          onChanged(message);
        }}
      />
    </>
  );
}
