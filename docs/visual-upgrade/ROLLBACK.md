# AimGODLabX Visual Upgrade — Rollback & Recovery Guide

This repository contains a protected baseline created **before** any visual/UX upgrade changes were applied.

## Baseline Reference

| Artifact | Identifier / Location |
| --- | --- |
| Checkpoint Branch | `checkpoint/pre-visual-upgrade` |
| Annotated Baseline Tag | `baseline-pre-visual-upgrade` |
| Baseline Commit SHA | `be3cea108cdab87f745a72ec9c27f7035e02d84a` |
| Off-Repo Bundle Backup | `../aimgodlabx-baseline.bundle` |
| Baseline Screenshots | `docs/visual-upgrade/baseline/` (`1280x720`, `1440x900`, `1920x1080`) |

> **Database note:** Zero Supabase migrations are modified or required by this visual upgrade.

---

## 1. Quick Rollback to Baseline (Non-Destructive)

To run or inspect the exact pre-upgrade application immediately without discarding `feature/visual-upgrade`:

```powershell
# Switch straight to the protected checkpoint branch
git switch checkpoint/pre-visual-upgrade

# Or detach cleanly at the annotated baseline tag
git checkout baseline-pre-visual-upgrade
```

To restore `main` / a clean branch back to the baseline state without rewriting checkpoint history:

```powershell
git switch -c restore/from-baseline baseline-pre-visual-upgrade
```

---

## 2. Compare Upgrade vs. Baseline

Compare changed files or full diff between the baseline tag and `feature/visual-upgrade`:

```powershell
# Summary of files changed since baseline
git diff --stat baseline-pre-visual-upgrade..feature/visual-upgrade

# Inspect diff for a specific file
git diff baseline-pre-visual-upgrade..feature/visual-upgrade -- src/index.css
```

---

## 3. Revert Individual Phase Commits

Each phase on `feature/visual-upgrade` is committed separately. To undo a single phase cleanly while preserving later or earlier commits:

```powershell
# View phase commits
git log --oneline baseline-pre-visual-upgrade..feature/visual-upgrade

# Revert a specific phase commit safely (creates a reverse commit)
git revert <commit-sha>
```

---

## 4. Recover from the Off-Repo Bundle Backup

If the local `.git` history is ever damaged, clone a fresh copy from the off-repo bundle:

```powershell
git clone ../aimgodlabx-baseline.bundle aimgod-restored
cd aimgod-restored
git checkout baseline-pre-visual-upgrade
npm install
npm run build
```

---

## 5. Temporary Worktree Verification (Used to Test Rollback)

To verify the baseline tag builds cleanly side-by-side without touching your working directory:

```powershell
git worktree add ../aimgod-verify-rollback baseline-pre-visual-upgrade
cd ../aimgod-verify-rollback
npm ci --prefer-offline
npm run build
cd ../AIMGOD_trainer
git worktree remove ../aimgod-verify-rollback
```
