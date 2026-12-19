import {Plus, ShieldAlert, Trash2, Users} from 'lucide-react';
import {useEffect, useState} from 'react';
import {sanitizeFirstName} from '../../lib/stokvel';
import type {Stokvel, StokvelMember, StokvelType} from '../../types/grocery';

export interface StokvelSetupProps {
  stokvel: Stokvel | null;
  onSave: (next: Stokvel) => void;
  onDelete?: (id: string) => void;
  onNotify: (msg: string) => void;
}

function makeMemberId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function StokvelSetup({
  stokvel,
  onSave,
  onDelete,
  onNotify,
}: StokvelSetupProps) {
  const [name, setName] = useState(stokvel?.name ?? '');
  const [type, setType] = useState<StokvelType>(stokvel?.type ?? 'hamper');
  const [monthlyContribution, setMonthlyContribution] = useState<string>(
    String(stokvel?.monthlyContribution ?? 300)
  );
  const [targetDate, setTargetDate] = useState<string>(
    stokvel?.targetDate ?? '2026-12-15'
  );
  const [members, setMembers] = useState<StokvelMember[]>(
    stokvel?.members?.length
      ? stokvel.members
      : [
          {id: makeMemberId(), firstName: 'Lerato'},
          {id: makeMemberId(), firstName: 'Thabo'},
          {id: makeMemberId(), firstName: 'Nomsa'},
        ]
  );
  const [newMemberName, setNewMemberName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(stokvel?.name ?? '');
    setType(stokvel?.type ?? 'hamper');
    setMonthlyContribution(String(stokvel?.monthlyContribution ?? 300));
    setTargetDate(stokvel?.targetDate ?? '2026-12-15');
    setMembers(
      stokvel?.members?.length
        ? stokvel.members
        : [
            {id: makeMemberId(), firstName: 'Lerato'},
            {id: makeMemberId(), firstName: 'Thabo'},
            {id: makeMemberId(), firstName: 'Nomsa'},
          ]
    );
    setConfirmDelete(false);
  }, [stokvel]);

  const handleAddMember = () => {
    const clean = sanitizeFirstName(newMemberName, '');
    if (!clean) return;
    setMembers((prev) => [...prev, {id: makeMemberId(), firstName: clean}]);
    setNewMemberName('');
  };

  const handleUpdateMemberName = (id: string, raw: string) => {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === id
          ? {...m, firstName: raw.replace(/[0-9+@#().,:;!?]/g, '').slice(0, 32)}
          : m
      )
    );
  };

  const handleUpdateMemberOverride = (id: string, raw: string) => {
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              contributionOverride:
                trimmed !== '' && Number.isFinite(parsed) && parsed >= 0
                  ? Math.round(parsed * 100) / 100
                  : undefined,
            }
          : m
      )
    );
  };

  const handleRemoveMember = (id: string) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const handleMemberCountPreset = (count: number) => {
    const safe = Math.max(1, Math.min(30, Math.floor(count)));
    setMembers((prev) => {
      if (safe === prev.length) return prev;
      if (safe < prev.length) return prev.slice(0, safe);
      const next = [...prev];
      while (next.length < safe) {
        next.push({id: makeMemberId(), firstName: `Member${next.length + 1}`});
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || 'December Stokvel';
    const monthly = Math.max(0, Number(monthlyContribution) || 0);
    const cleanedMembers = members.map((m, idx) => ({
      ...m,
      firstName: sanitizeFirstName(m.firstName, `Member${idx + 1}`),
    }));

    const next: Stokvel = {
      id: stokvel?.id ?? `sv-${Date.now().toString(36)}`,
      name: trimmedName,
      type,
      monthlyContribution: Math.round(monthly * 100) / 100,
      targetDate: targetDate.trim() || undefined,
      members: cleanedMembers,
      ledger: stokvel?.ledger ?? [],
      hamperTemplate: stokvel?.hamperTemplate ?? 'festive',
      hamperLines: stokvel?.hamperLines ?? [],
      sharedBulkBuy: stokvel?.sharedBulkBuy ?? false,
      createdAt: stokvel?.createdAt ?? Date.now(),
    };
    onSave(next);
    onNotify(stokvel ? 'Stokvel settings saved' : `Created "${trimmedName}"`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--gb-shadow-card)]">
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-[var(--gb-text)]">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <p>
            <strong>Privacy note:</strong> Only add first names and amounts you&apos;re comfortable storing.
            Never enter phone numbers, email addresses, or ID numbers. Stokvel Mode is for planning and
            record-keeping only and never handles money or payments.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
              Stokvel name
            </span>
            <input
              type="text"
              required
              data-testid="stokvel-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Festive Family Hamper"
              maxLength={64}
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
              Group type
            </span>
            <select
              data-testid="stokvel-type-select"
              value={type}
              onChange={(e) => setType(e.target.value as StokvelType)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            >
              <option value="hamper">Festive / bulk hamper</option>
              <option value="monthly">Monthly staples club</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
              Monthly contribution (R per member)
            </span>
            <input
              type="number"
              min="0"
              step="10"
              inputMode="decimal"
              data-testid="stokvel-monthly-input"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContribution(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm text-[var(--gb-text)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
              Target buy date (optional)
            </span>
            <input
              type="date"
              data-testid="stokvel-target-date-input"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
          </label>
        </div>

        {/* Members */}
        <div className="space-y-3 pt-2 border-t border-[var(--gb-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
              <span className="text-sm font-bold text-[var(--gb-text)]">
                Members ({members.length}) — first names only
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--gb-text-muted)]">
              <span>Count:</span>
              <input
                type="number"
                min={1}
                max={30}
                value={members.length}
                onChange={(e) => handleMemberCountPreset(Number(e.target.value) || 1)}
                className="w-16 min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-2 text-center text-sm font-semibold text-[var(--gb-text)] tabular-nums"
              />
            </label>
          </div>

          <div className="space-y-2">
            {members.map((member, idx) => (
              <div key={member.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={member.firstName}
                  onChange={(e) => handleUpdateMemberName(member.id, e.target.value)}
                  placeholder={`Member ${idx + 1} first name`}
                  aria-label={`Member ${idx + 1} first name`}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
                />
                <input
                  type="number"
                  min="0"
                  step="10"
                  inputMode="decimal"
                  value={member.contributionOverride ?? ''}
                  onChange={(e) => handleUpdateMemberOverride(member.id, e.target.value)}
                  placeholder={`R${monthlyContribution || '0'}`}
                  aria-label={`${member.firstName || 'Member'} custom monthly amount`}
                  title="Optional custom monthly amount (R)"
                  className="w-24 min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-2.5 text-sm text-[var(--gb-text)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveMember(member.id)}
                  disabled={members.length <= 1}
                  aria-label={`Remove ${member.firstName}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gb-border)] text-[var(--gb-text-muted)] hover:text-red-600 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddMember();
                }
              }}
              placeholder="Add member first name"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
            <button
              type="button"
              onClick={handleAddMember}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-4 text-sm font-semibold text-[var(--gb-text)] hover:opacity-85 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <button
          type="submit"
          data-testid="stokvel-save-btn"
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-bold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors cursor-pointer"
        >
          {stokvel ? 'Save stokvel settings' : 'Create stokvel'}
        </button>
      </div>

      {/* Explicit Delete section */}
      {stokvel && onDelete && (
        <div className="rounded-2xl border border-red-500/30 bg-[var(--gb-surface)] p-4 space-y-2.5">
          {!confirmDelete ? (
            <button
              type="button"
              data-testid="stokvel-delete-trigger"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 px-4 text-sm font-semibold text-red-700 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete this stokvel and all its data</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                Permanently delete &ldquo;{stokvel.name}&rdquo;, its member list, ledger records, and hamper plan?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="stokvel-delete-confirm"
                  onClick={() => onDelete(stokvel.id)}
                  className="flex-1 min-h-[44px] rounded-xl bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700 cursor-pointer"
                >
                  Yes, delete permanently
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 text-sm font-semibold text-[var(--gb-text)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
