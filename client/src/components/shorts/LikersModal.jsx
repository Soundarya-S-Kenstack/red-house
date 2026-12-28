import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Avatar from "../common/Avatar";
import Button from "../common/Button";
import Modal from "../common/Modal";
import { api } from "../../lib/api";

/** Who liked a short. Partners link to their profile. */
export default function LikersModal({ shortId, onClose }) {
  const [people, setPeople] = useState(null);
  const [next, setNext] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback((cursor) => api.get(`/shorts/${shortId}/likes`, { cursor })
    .then((d) => {
      setPeople((p) => (cursor ? [...p, ...d.items] : d.items));
      setNext(d.nextCursor);
      setFailed(false);
    })
    .catch(() => setFailed(true)), [shortId]);
  useEffect(() => { load(); }, [load]);

  return (
    <Modal open onClose={onClose} title="Liked by" size="sm">
      {!people && !failed && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-10 rounded-lg" />)}</div>}
      {failed && <div className="text-center text-sm text-ink-secondary">Couldn&apos;t load the list. <button type="button" className="font-semibold text-brand" onClick={() => load(next)}>Try again</button></div>}
      {people?.length === 0 && <p className="text-center text-sm text-ink-secondary">No likes yet.</p>}
      <ul className="space-y-3">
        {people?.map((p, i) => {
          const row = <><Avatar src={p.avatar} alt="" className="h-10 w-10" /><span className="truncate text-sm font-semibold text-ink">{p.name}</span></>;
          // The list has no ids to key on, and only ever grows at its end.
          return <li key={i}>{p.agentId ? <Link to={`/agents/${p.agentId}`} className="flex items-center gap-3">{row}</Link> : <div className="flex items-center gap-3">{row}</div>}</li>;
        })}
      </ul>
      {next && !failed && <Button variant="outline" size="sm" className="mx-auto mt-4 flex" onClick={() => load(next)}>Load more</Button>}
    </Modal>
  );
}
