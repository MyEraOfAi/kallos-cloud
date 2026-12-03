import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen, Plus, UploadCloud, Globe, FileText, Search, Trash2,
  RefreshCw, CheckCircle2, AlertCircle, Clock, Sparkles, Database
} from 'lucide-react';
import { api } from '../lib/api';

export const KnowledgeBaseCenter: React.FC = () => {
  const [kbs, setKbs] = useState<any[]>([]);
  const [selectedKb, setSelectedKb] = useState<any | null>(null);
  const [sources, setSources] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newKbName, setNewKbName] = useState('');
  const [newKbDesc, setNewKbDesc] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLatency, setSearchLatency] = useState<number | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadKbs = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.listKnowledgeBases();
      setKbs(list);
      if (list.length > 0 && !selectedKb) {
        setSelectedKb(list[0]);
      } else if (selectedKb) {
        const updated = list.find((k: any) => k.id === selectedKb.id) || list[0] || null;
        setSelectedKb(updated);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load knowledge bases');
    } finally {
      setLoading(false);
    }
  };

  const loadKbDetails = async (kbId: string) => {
    try {
      const [srcs, jbs] = await Promise.all([
        api.listKnowledgeSources(kbId),
        api.listKnowledgeJobs(kbId),
      ]);
      setSources(srcs);
      setJobs(jbs);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load knowledge base details');
    }
  };

  useEffect(() => {
    loadKbs();
  }, []);

  useEffect(() => {
    if (selectedKb?.id) {
      loadKbDetails(selectedKb.id);
    } else {
      setSources([]);
      setJobs([]);
    }
  }, [selectedKb?.id]);

  const handleCreateKb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKbName.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const created = await api.createKnowledgeBase(newKbName.trim(), newKbDesc.trim());
      setNewKbName('');
      setNewKbDesc('');
      await loadKbs();
      setSelectedKb(created);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create knowledge base');
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedKb) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const contentBase64 = btoa(binary);

      await api.uploadKnowledgeFile(selectedKb.id, {
        filename: file.name,
        mimeType: file.type,
        contentBase64,
      });
      await loadKbDetails(selectedKb.id);
      await loadKbs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'File upload failed');
    } finally {
      setIsBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKb || !urlInput.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await api.importKnowledgeUrl(selectedKb.id, urlInput.trim());
      setUrlInput('');
      await loadKbDetails(selectedKb.id);
      await loadKbs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'URL import failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleTextAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKb || !textTitle.trim() || !textContent.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await api.addKnowledgeText(selectedKb.id, textTitle.trim(), textContent.trim());
      setTextTitle('');
      setTextContent('');
      await loadKbDetails(selectedKb.id);
      await loadKbs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add text knowledge');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKb || !searchQuery.trim()) return;
    setErrorMsg(null);
    try {
      const res = await api.searchKnowledgeBase(selectedKb.id, searchQuery.trim());
      setSearchResults(res.results || []);
      setSearchLatency(res.latencyMs ?? null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Search failed');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
              Knowledge Base & Hybrid RAG
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold">
              SQLite FTS5 + Vector RRF
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Upload PDF, DOCX, TXT, MD, CSV files, import public URLs, or add FAQs. Ground AI agent answers with source citations.
          </p>
        </div>

        <button
          onClick={() => loadKbs()}
          className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-slate-300 border border-white/[0.08] transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: KB List & Create */}
        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleCreateKb} className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-5 space-y-3 text-xs font-mono">
            <div className="font-bold text-white font-heading text-sm flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-400" />
              <span>Create Knowledge Base</span>
            </div>
            <input
              type="text"
              required
              value={newKbName}
              onChange={(e) => setNewKbName(e.target.value)}
              placeholder="e.g. Horizon 3BHK Pricing & FAQs"
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
            />
            <input
              type="text"
              value={newKbDesc}
              onChange={(e) => setNewKbDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={isBusy || !newKbName.trim()}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 font-heading"
            >
              <Plus className="w-4 h-4" />
              <span>Create Knowledge Base</span>
            </button>
          </form>

          <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden">
            <div className="p-4 bg-[#06080F] border-b border-white/[0.07] text-xs font-mono text-slate-400">
              Organization Knowledge Bases ({kbs.length})
            </div>
            {kbs.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-slate-500">
                No knowledge bases created yet.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {kbs.map((kb) => (
                  <div
                    key={kb.id}
                    onClick={() => setSelectedKb(kb)}
                    className={`p-4 cursor-pointer transition flex items-center justify-between ${
                      selectedKb?.id === kb.id ? 'bg-cyan-500/[0.08] border-l-2 border-cyan-400' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-white text-xs font-heading">{kb.name}</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {kb.source_count || 0} sources • {kb.embedding_model}
                      </div>
                    </div>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await api.deleteKnowledgeBase(kb.id);
                        setSelectedKb(null);
                        await loadKbs();
                      }}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Active KB Sources, Ingestion & Hybrid Search */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedKb ? (
            <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-12 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-cyan-400 mx-auto" />
              <h3 className="text-sm font-bold text-white font-heading">Select or Create a Knowledge Base</h3>
              <p className="text-xs text-slate-400">Upload documents, URLs, or FAQs to ground your AI voice agents.</p>
            </div>
          ) : (
            <>
              {/* Ingestion Controls */}
              <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-white font-heading">{selectedKb.name}</h3>
                    <p className="text-[11px] font-mono text-slate-400">
                      Supported files: PDF, DOCX, TXT, MD, CSV (max 5 MB) • SSRF-protected URL import
                    </p>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept=".pdf,.docx,.txt,.md,.csv"
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isBusy}
                    className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold inline-flex items-center gap-2 font-heading"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>{isBusy ? 'Indexing...' : 'Upload Document'}</span>
                  </button>
                </div>

                {/* URL Import */}
                <form onSubmit={handleUrlImport} className="flex gap-2 text-xs font-mono">
                  <div className="relative flex-1">
                    <Globe className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/pricing-faq"
                      className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl pl-9 pr-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy || !urlInput.trim()}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white font-bold disabled:opacity-40"
                  >
                    Import URL
                  </button>
                </form>

                {/* Manual Text / FAQ */}
                <form onSubmit={handleTextAdd} className="space-y-2 text-xs font-mono pt-2 border-t border-white/[0.06]">
                  <input
                    type="text"
                    value={textTitle}
                    onChange={(e) => setTextTitle(e.target.value)}
                    placeholder="Manual FAQ / Policy Title (e.g. Booking & Cancellation Policy)"
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <textarea
                    rows={3}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Paste verified product pricing, FAQs, or policy details..."
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !textTitle.trim() || !textContent.trim()}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-cyan-300 font-bold disabled:opacity-40"
                  >
                    + Add Text / FAQ
                  </button>
                </form>
              </div>

              {/* Hybrid Search Tester */}
              <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-5 space-y-3">
                <form onSubmit={handleSearch} className="flex gap-2 text-xs font-mono">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Test hybrid retrieval query (e.g. 3BHK east facing price)..."
                      className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl pl-9 pr-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold"
                  >
                    Search
                  </button>
                </form>

                {searchLatency !== null && (
                  <div className="text-[10px] font-mono text-slate-400">
                    Retrieved {searchResults.length} chunks in {searchLatency}ms
                  </div>
                )}

                {searchResults.map((r) => (
                  <div key={r.chunkId} className="p-3 rounded-xl bg-[#06080F] border border-cyan-500/20 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-cyan-400">
                      <span className="font-bold flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> {r.sourceName} • {r.sectionTitle}
                        {r.pageNumber ? ` (p.${r.pageNumber})` : ''}
                      </span>
                      <span>RRF: {r.score}</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{r.content}</p>
                  </div>
                ))}
              </div>

              {/* Indexed Sources & Jobs */}
              <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden">
                <div className="p-4 bg-[#06080F] border-b border-white/[0.07] flex items-center justify-between text-xs font-mono text-slate-400">
                  <span>Indexed Sources ({sources.length})</span>
                  <span>Recent Jobs: {jobs.length}</span>
                </div>
                {sources.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-slate-500">No sources added yet.</div>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {sources.map((src) => (
                      <div key={src.id} className="p-4 flex items-center justify-between gap-3 text-xs font-mono">
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                          <div className="truncate">
                            <div className="font-bold text-white truncate">{src.source_name}</div>
                            <div className="text-[10px] text-slate-400">
                              {src.source_type.toUpperCase()} • {src.chunk_count} chunks • v{src.version}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {src.processing_status === 'ready' && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Ready
                            </span>
                          )}
                          {src.processing_status === 'failed' && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 text-[10px] inline-flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Failed
                            </span>
                          )}
                          {(src.processing_status === 'queued' || src.processing_status === 'processing') && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 text-[10px] inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {src.processing_status}
                            </span>
                          )}
                          <button
                            onClick={async () => {
                              await api.reprocessKnowledgeSource(selectedKb.id, src.id);
                              await loadKbDetails(selectedKb.id);
                            }}
                            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300"
                            title="Reprocess"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              await api.deleteKnowledgeSource(selectedKb.id, src.id);
                              await loadKbDetails(selectedKb.id);
                              await loadKbs();
                            }}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                            title="Delete Source"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
