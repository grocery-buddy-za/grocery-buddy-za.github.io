# Contributing to Grocery Buddy ZA

Thanks for helping improve **Grocery Buddy ZA**. Please follow this workflow so edits stay clean and never overwrite each other.

## Ground Rules

1. **Pull before you push.**
   Always sync your local branch with the latest remote changes before writing new code or pushing:
   ```bash
   git pull --rebase origin main
   ```

2. **One editor at a time (AI Studio or Lovable).**
   Never make concurrent edits from both AI Studio and Lovable on the same branch. Finish and merge or sync changes from one tool completely before opening the project in the other.

3. **Keep commits small and focused.**
   Split unrelated work (catalogue updates, UI tweaks, logic fixes) into separate, readable commits with clear commit messages.

4. **Work on a branch and merge by Pull Request.**
   Do not commit directly to `main`. Create a short-lived branch, open a Pull Request, and wait for the **CI** workflow (`npx tsc --noEmit`, `npm run lint`, `npm test`) to pass before merging:
   ```bash
   git checkout -b feat/your-change
   # make small commits
   git push -u origin feat/your-change
   ```

## Local Checks Before Opening a PR

```bash
npm ci --legacy-peer-deps
npx tsc --noEmit
npm run lint
npm test
```
