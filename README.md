# UK Retirement Planner

A self-contained web app for modelling retirement plans for UK-based citizens. It lets you enter pension fund details, retirement ages, income goals, tax-free cash, state pension assumptions, and growth/fee assumptions, then shows:

- projected pension balances under cautious, expected, and optimistic scenarios
- annual retirement income split between drawdown, state pension, and other income
- a condensed year-by-year planning table

## Run locally

Because the app is static HTML, CSS and JavaScript, you can open `index.html` directly in a browser or serve it locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Notes

- Inputs and projections are shown in today's money, so inflation is factored into the real return assumptions.
- This is an educational planner, not regulated financial advice.
- The calculator intentionally keeps key assumptions editable so you can tune the model as tax rules, pension assumptions or personal plans change.
