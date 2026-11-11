import { Link } from "react-router-dom";
import { Phone, Star } from "lucide-react";
import { motion } from "framer-motion";
import Avatar from "../common/Avatar";

export default function AgentCard({ agent }) {
  return (
    <motion.div whileHover={{ y: -3 }} className="card p-5 flex flex-col items-center text-center">
      <Avatar src={agent.avatar} alt={agent.name} className="w-20 h-20 ring-4 ring-brand-light" />
      <h3 className="mt-3 font-semibold text-ink">{agent.name}</h3>
      <div className="mt-2 flex items-center gap-1 text-brand-accent text-xs"><Star className="w-3.5 h-3.5 fill-brand-accent" /> {agent.rating} · {agent.city}</div>
      <div className="mt-2 text-xs text-ink-secondary">{agent.listings} active listings · {agent.specialization}</div>
      <div className="mt-4 flex gap-2 w-full">
        <Link to={`/agents/${agent.id}`} className="btn-outline btn-sm flex-1">Profile</Link>
        <a href={`tel:${agent.phone}`} className="btn-primary btn-sm flex-1"><Phone className="w-3.5 h-3.5" /> Call</a>
      </div>
    </motion.div>
  );
}
