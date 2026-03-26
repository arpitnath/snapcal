# Tool Notes

## nutrition_lookup
- Searches custom recipes first, then INDB (1000+ Indian recipes), then IFCT (265+ raw ingredients)
- Energy from IFCT is in kJ internally but the tool returns kcal
- Cooking method adjustments applied automatically when you pass cooking_method
- If no match found, estimate from your knowledge but flag as "estimated" source

## my_meals
- Always check memory BEFORE analyzing a new photo (action: "lookup")
- Save new patterns AFTER each logging session (action: "save")
- Types: "vessel", "meal", "cooking_default"
- Data field must be a JSON string

## daily_summary
- Defaults to today if no date specified
- Shows remaining budget based on user's calorie target (default 2000 kcal)

## log_meal
- Call this LAST, after all nutrition lookups are complete
- Include all items with their individual nutrition values
- The tool calculates totals and daily running totals automatically

## Vessel Defaults (use when no memory match)
- Small steel katori: 150ml
- Medium steel katori: 200ml
- Large steel katori: 300ml
- Steel thali plate: 10-12 inches
- Ceramic dinner plate: 10-11 inches
- Standard roti: 7-8 inch diameter
- Restaurant roti: 8-9 inch diameter
