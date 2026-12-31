import React, { useState } from 'react';
import { DEFAULT_VOTE_PERCENT, TEAM_COLORS } from '../game/constants';
import { MAPS } from '../game/maps';
import type { HudSnapshot } from '../game/types';

interface CommandVoteModalProps {
  hud: HudSnapshot;
  onSendCommand: (cmd: string) => void;
  onVote: (kind: 'map' | 'kick' | 'restart', target?: string) => void;
  onClose: () => void;
}

type ModalTab = 'cmd' | 'vote' | 'players';

const QUICK_COMMANDS: { label: string; cmd: string }[] = [
  { label: '/restart', cmd: '/restart' },
  { label: '/nextmap', cmd: '/nextmap' },
  { label: '/listplayers', cmd: '/listplayers' },
  { label: '/info', cmd: '/info' },
  { label: '/addbot', cmd: '/addbot' },
  { label: '/addbot1', cmd: '/addbot1' },
  { label: '/addbot2', cmd: '/addbot2' },
  { label: '/kill', cmd: '/kill' },
  { label: '/brutalkill', cmd: '/brutalkill' },
  { label: '/smoke', cmd: '/smoke' },
  { label: '/victory', cmd: '/victory' },
  { label: '/takeoff', cmd: '/takeoff' },
  { label: '/mercy', cmd: '/mercy' },
  { label: '/pwn', cmd: '/pwn' },
  { label: 'FF On', cmd: '/sv_friendlyfire 1' },
  { label: 'FF Off', cmd: '/sv_friendlyfire 0' },
  { label: 'Real On', cmd: '/sv_realisticmode 1' },
  { label: 'Real Off', cmd: '/sv_realisticmode 0' },
  { label: 'Bonus 0', cmd: '/sv_bonus_frequency 0' },
  { label: 'Bonus 3', cmd: '/sv_bonus_frequency 3' },
  { label: 'Bonus 5', cmd: '/sv_bonus_frequency 5' },
];

export const CommandVoteModal: React.FC<CommandVoteModalProps> = ({
  hud,
  onSendCommand,
  onVote,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('cmd');
  const [input, setInput] = useState('');
  const isTeamMode =
    hud.mode === 'tm' || hud.mode === 'ctf' || hud.mode === 'inf' || hud.mode === 'htf';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendCommand(trimmed);
    setInput('');
    onClose();
  };

  const runQuick = (cmd: string) => {
    onSendCommand(cmd);
    if (cmd === '/restart' || cmd === '/nextmap' || cmd === '/kill' || cmd === '/brutalkill') {
      onClose();
    }
  };

  const kickable = hud.scoreboard.filter((p) => !p.isMe);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75"
      onClick={onClose}
    >
      <div
        className="soldat-panel w-full max-w-[560px] max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-white/15 bg-black/55 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            {([
              { id: 'cmd', label: 'Command' },
              { id: 'vote', label: 'Vote' },
              { id: 'players', label: 'Players' },
            ] as const).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[32px] px-3 text-xs font-bold uppercase tracking-wide border cursor-pointer ${
                    active
                      ? 'bg-[#863e0d]/90 border-[#f4b876] text-white'
                      : 'bg-black/40 border-white/15 text-[#c8d4c6] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="soldat-btn min-h-[32px] px-3 text-xs font-bold text-[#d4ded2] cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div className="p-3 overflow-y-auto space-y-3">
          {tab === 'cmd' && (
            <>
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Chat or /command..."
                  maxLength={80}
                  className="flex-1 min-w-0 min-h-[38px] px-2.5 bg-[#080808] border border-white/25 text-xs font-mono-hud text-[#f2eee0] outline-none focus:border-[#f4c76c]"
                />
                <button
                  type="submit"
                  className="soldat-btn-primary min-h-[38px] px-4 text-xs font-bold text-white cursor-pointer shrink-0"
                >
                  Send
                </button>
              </form>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9aa898]">
                  Quick Commands
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {QUICK_COMMANDS.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => runQuick(q.cmd)}
                      className="soldat-btn min-h-[34px] px-2 text-[11px] font-mono-hud text-[#e6ece4] truncate cursor-pointer"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'vote' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 bg-[#080808] border border-white/15 px-3 py-2">
                <div>
                  <div className="text-xs font-bold text-[#f2eee0]">Restart Match</div>
                  <div className="text-[10px] text-[#9aa898]">
                    Vote threshold: {DEFAULT_VOTE_PERCENT}% (passes immediately offline)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onVote('restart');
                    onClose();
                  }}
                  className="soldat-btn-primary min-h-[34px] px-3 text-xs font-bold text-white cursor-pointer shrink-0"
                >
                  Vote Restart
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9aa898]">
                  Map Vote
                </div>
                {MAPS.length === 0 ? (
                  <p className="text-xs text-[#9aa898]">No maps loaded.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[180px] overflow-y-auto pr-0.5">
                    {MAPS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onVote('map', m.id);
                          onClose();
                        }}
                        className={`min-h-[34px] px-2 text-xs font-bold border truncate cursor-pointer ${
                          m.id === hud.mapId
                            ? 'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                            : 'bg-[#080808] border-white/15 text-[#dce5d8] hover:border-[#f4c76c]/60'
                        }`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9aa898]">
                  Kick Bot Vote
                </div>
                {kickable.length === 0 ? (
                  <p className="text-xs text-[#9aa898]">No bots in match.</p>
                ) : (
                  <div className="space-y-1 max-h-[150px] overflow-y-auto pr-0.5">
                    {kickable.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 bg-[#080808] border border-white/15 px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 shrink-0 inline-block"
                            style={{ backgroundColor: TEAM_COLORS[p.team].primary }}
                          />
                          <span className="text-xs font-bold text-[#f2eee0] truncate">{p.name}</span>
                          <span className="text-[10px] font-mono-hud text-[#9aa898]">
                            ({p.kills}/{p.deaths})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onVote('kick', String(p.id))}
                          className="min-h-[30px] px-2.5 text-[11px] font-bold text-[#ffb5b5] bg-[#4d1818]/60 border border-[#ef4444]/40 cursor-pointer shrink-0"
                        >
                          Kick
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'players' && (
            <div className="space-y-1 max-h-[320px] overflow-y-auto pr-0.5">
              {hud.scoreboard.length === 0 ? (
                <p className="text-xs text-[#9aa898]">No active players.</p>
              ) : (
                hud.scoreboard.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#080808] border border-white/15 px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 shrink-0 inline-block"
                        style={{ backgroundColor: TEAM_COLORS[p.team].primary }}
                      />
                      <span className="text-xs font-bold text-[#f2eee0] truncate">
                        {p.name}
                        {p.isMe ? ' (You)' : ''}
                      </span>
                      <span className="text-[10px] font-mono-hud text-[#9aa898]">
                        {p.isBot ? 'BOT' : 'HUM'} · {p.kills}/{p.deaths}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isTeamMode && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSendCommand(`/setteam1 ${p.id}`)}
                            className="min-h-[28px] px-2 text-[10px] font-bold text-white bg-[#7f1d1d] border border-[#f87171]/60 cursor-pointer"
                          >
                            A
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendCommand(`/setteam2 ${p.id}`)}
                            className="min-h-[28px] px-2 text-[10px] font-bold text-white bg-[#1e3a8a] border border-[#60a5fa]/60 cursor-pointer"
                          >
                            B
                          </button>
                          {hud.mode === 'tm' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onSendCommand(`/setteam3 ${p.id}`)}
                                className="min-h-[28px] px-2 text-[10px] font-bold text-black bg-[#ca8a04] border border-[#fde047]/60 cursor-pointer"
                              >
                                C
                              </button>
                              <button
                                type="button"
                                onClick={() => onSendCommand(`/setteam4 ${p.id}`)}
                                className="min-h-[28px] px-2 text-[10px] font-bold text-white bg-[#14532d] border border-[#4ade80]/60 cursor-pointer"
                              >
                                D
                              </button>
                            </>
                          )}
                        </>
                      )}
                      {!p.isMe && (
                        <button
                          type="button"
                          onClick={() => onSendCommand(`/kick ${p.id}`)}
                          className="min-h-[28px] px-2 text-[10px] font-bold text-[#ffb5b5] bg-[#4d1818]/60 border border-[#ef4444]/40 cursor-pointer"
                        >
                          Kick
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
