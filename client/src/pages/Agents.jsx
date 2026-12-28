import { useEffect, useMemo, useState } from "react";
import Container from "../components/common/Container";
import Select from "../components/common/Select";
import SearchableSelect from "../components/common/SearchableSelect";
import Input from "../components/common/Input";
import AgentCard from "../components/agent/AgentCard";
import ResultsState from "../components/common/ResultsState";
import DirectoryLock from "../components/agent/DirectoryLock";
import { usePartnerDirectory } from "../hooks/usePartnerDirectory";
import { api } from "../lib/api";
import { SPECIALIZATION_OPTIONS, englishOf, tamilOf } from "../lib/bilingual";
import { Search } from "lucide-react";

export default function Agents() {
  const { status, agents, unlock, retry } = usePartnerDirectory();
  // District and city lists come from the master location API; agents carry
  // both names, so the filter matches on whichever level is picked.
  const [districts, setDistricts] = useState([]);
  const [cities, setCities] = useState([]);
  const [districtId, setDistrictId] = useState("");
  const [city, setCity] = useState("");
  const [spec, setSpec] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { api.get("/master/districts").then(setDistricts).catch(() => {}); }, []);
  useEffect(() => {
    if (!districtId) return;
    api.get(`/master/cities/${districtId}`).then(setCities).catch(() => setCities([]));
  }, [districtId]);

  const district = districts.find((d) => String(d.id) === districtId)?.name || "";
  const onDistrictChange = (e) => { setDistrictId(e.target.value); setCities([]); setCity(""); };

  const list = useMemo(() => agents.filter((a) =>
    (!district || a.district === district) &&
    (!city || a.city === city) &&
    (!spec || a.specialization === spec) &&
    (!q || `${a.name} ${a.agency}`.toLowerCase().includes(q.toLowerCase()))
  ), [agents, district, city, spec, q]);

  if (status === "locked") {
    return <Container className="py-16"><DirectoryLock onUnlock={unlock} /></Container>;
  }

  return (
    <Container className="py-8">
      <h1 className="text-2xl font-bold">Verified Tamil Nadu Channel Partners</h1>
      <p className="text-sm text-ink-secondary">Local experts across every district</p>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-[1fr_180px_180px_180px] gap-3">
        <Input prefix={<Search className="w-4 h-4 text-ink-muted" />} placeholder="Search name, agency" value={q} onChange={(e) => setQ(e.target.value)} />
        <SearchableSelect value={districtId} onChange={onDistrictChange} placeholder="Search district…"
          options={[{ value: "", label: "All districts" }, ...districts.map((d) => ({ value: String(d.id), label: englishOf(d), ta: tamilOf(d) }))]} />
        <SearchableSelect value={city} onChange={(e) => setCity(e.target.value)} disabled={!districtId} placeholder="Search city…"
          options={[{ value: "", label: districtId ? "All cities" : "Select district first" }, ...cities.map((c) => ({ value: c.name, label: englishOf(c), ta: tamilOf(c) }))]} />
        <Select value={spec} onChange={(e) => setSpec(e.target.value)} options={[
          { value: "", label: "All specializations" },
          ...SPECIALIZATION_OPTIONS,
        ]} />
      </div>
      <div className="mt-6">
        <ResultsState
          loading={status === "loading"}
          error={status === "error"}
          onRetry={retry}
          isEmpty={list.length === 0}
          skeletonCount={8}
          gridClassName="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
          errorTitle="Couldn't load channel partners"
          emptyTitle={agents.length ? "No channel partners match" : "No channel partners listed yet"}
          emptyDescription={agents.length ? "Try a different search or clear your filters." : "Check back soon — we're onboarding channel partners across Tamil Nadu."}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {list.map((a) => <AgentCard key={a.id} agent={a} />)}
          </div>
        </ResultsState>
      </div>
    </Container>
  );
}
