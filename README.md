# Morning Ledger

A daily business, economics and markets brief, with lessons, mental models and an outlook scorecard.

Every morning at about 6 am India time, `pipeline/brief.py` runs on GitHub. It collects news and prices, asks the AI to explain them, checks the answer, and saves it in `data/`. The phone app reads that file.

## Set up
1. Create a **public** GitHub project named `morning-ledger` and upload everything in this folder, including `.github`.
2. In the project, open Settings, Secrets and variables, Actions. Add three repository secrets:
   - `OPENROUTER_API_KEY` from openrouter.ai
   - `FINNHUB_API_KEY` from finnhub.io
   - `FRED_API_KEY` from fredaccount.stlouisfed.org/apikeys
3. Open Actions, Daily brief, Run workflow. A green tick means the brief is saved.
4. In the app, open Settings and press Save and check.

Never put a key in a file. This project is public.

## Change things
- News sources, prices, the AI model, and the description of you: `pipeline/config.json`
- Lessons and mental models: `app/content/library.json`
- App screens: `app/ui`. Then raise the number in `app/VERSION` and run `app/build.sh`.

## Good to know
- If a news site or price source fails, the brief uses the others. Settings in the app lists what worked.
- If the AI's answer fails the checks three times, no brief is saved and the last one stays.
- Outlook questions are set once a week and marked automatically when they end.
- The brief explains news. It is not financial advice.
