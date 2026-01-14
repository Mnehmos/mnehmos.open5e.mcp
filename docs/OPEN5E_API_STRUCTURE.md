# Open5e-API Data Structure Reference

> Reference document for the open5e-api repository structure and contribution patterns.
> Based on exploration of `F:\Github\open5e-api`

---

## Overview

Open5e-API is a Django REST Framework-based JSON API for D&D 5th Edition content. The project is currently undergoing migration from **v1 (flat JSON)** to **v2 (relational data)**.

---

## Data Directory Structure

### V1 Format (`data/v1/`)

**Organization:** Source-based directories

```
data/v1/
├── wotc-srd/              # Wizards of the Coast SRD
│   ├── Document.json      # Source metadata
│   ├── Monster.json       # Monsters
│   ├── Spell.json         # Spells
│   └── CharClass.json     # Classes
├── tob/                   # Tome of Beasts
├── kp/                    # Kobold Press
└── {source-slug}/
    └── {ResourceType}.json
```

**V1 Resource Types:**
- `Archetype`, `Armor`, `Background`, `CharClass`, `Condition`
- `Feat`, `MagicItem`, `Monster`, `MonsterSpell`, `Plane`
- `Race`, `Section`, `Spell`, `SpellList`, `Subrace`, `Weapon`

**V1 Fixture Format:**
```json
{
  "model": "api.monster",
  "pk": "aboleth",
  "fields": {
    "name": "Aboleth",
    "size": "Large",
    "type": "Aberration",
    "hit_points": 135,
    "actions_json": "[{\"name\": \"Multiattack\", ...}]",
    "speed_json": "{\"walk\": 10, \"swim\": 40}",
    "document": 32
  }
}
```

**V1 Characteristics:**
- Flat structure with JSON-encoded strings for complex fields
- Fields like `actions_json`, `speed_json` store arrays as strings
- Foreign key references via integer `document` field
- Capitalized size values: `"Large"`, `"Medium"`

---

### V2 Format (`data/v2/`)

**Organization:** Publisher-based, then source

```
data/v2/
├── GameSystem.json        # 5e 2014, 5e 2024, A5E
├── License.json           # OGL, CC-BY-4.0
├── Publisher.json         # WotC, Kobold Press
├── wizards-of-the-coast/
│   └── srd-2024/
│       ├── Creature.json
│       ├── CreatureAction.json
│       ├── Spell.json
│       └── ...
└── kobold-press/
    └── tome-of-beasts/
        └── ...
```

**V2 Resource Types:**
- `Creature`, `CreatureAction`, `CreatureActionAttack`, `CreatureTrait`
- `Spell`, `SpellCastingOption`
- `CharacterClass`, `ClassFeature`, `ClassFeatureItem`
- `Armor`, `Weapon`, `Item`
- `Background`, `Feat`, `Species` (Race)
- Supporting: `Alignment`, `Condition`, `DamageType`, `Environment`, `Language`, `Size`

**V2 Fixture Format:**
```json
{
  "model": "api_v2.creature",
  "pk": "srd-2024_aboleth",
  "fields": {
    "name": "Aboleth",
    "document": "srd-2024",
    "size": "large",
    "type": "aberration",
    "hit_points": 150,
    "challenge_rating_decimal": "10.000",
    "languages": ["deep-speech"],
    "damage_immunities": []
  }
}
```

**V2 Characteristics:**
- Fully normalized relational structure
- Foreign keys to separate entities (string slugs, not integers)
- Composite primary keys: `"{document}_{slug}"`
- Lowercase enums: `"large"`, `"medium"`
- Arrays for many-to-many relationships

---

## Key Differences: V1 vs V2

| Aspect | V1 | V2 |
|--------|----|----|
| Model prefix | `api.` | `api_v2.` |
| Document FK | Integer ID | String slug |
| Primary key | Slug only | `{document}_{slug}` |
| Size values | Capitalized | Lowercase |
| Complex fields | JSON strings | Separate related models |
| Relationships | Implicit | Explicit FKs and M2M |

---

## Contribution Workflow

### Adding V1 Content

1. Edit JSON files in `data/v1/{source-slug}/`
2. Follow existing structure for each resource type
3. New sources need `Document.json` with license metadata

### Adding V2 Content

1. Use Django admin interface for live editing, OR
2. Edit exported JSON files directly
3. Must associate content with a Document
4. Use composite key format: `{document}_{slug}`

### Testing

```bash
# Install dependencies
pipenv install --dev

# Load fixtures and build database
pipenv run python manage.py quicksetup --noindex

# Run development server (required for tests)
pipenv run python manage.py runserver

# Run tests
pipenv run pytest
```

**Critical:** Must rerun `quicksetup` after editing any JSON files!

---

## Validation Rules

### Slug Format
- Lowercase alphanumeric with hyphens
- Pattern: `^[a-z0-9-]+$`

### V1-Specific
- JSON-encoded fields must be valid JSON
- `document` must be valid integer FK
- `ritual` and `concentration` are `"yes"` or `"no"` strings

### V2-Specific
- Primary key must match `{document}_{slug}` pattern
- `challenge_rating_decimal` format: `"X.XXX"` (e.g., `"10.000"`)
- Many-to-many fields are arrays of slugs

### Unicode
- Prefer actual Unicode characters over `\uXXXX` escapes
- Run `scripts/data_test.py` to validate

---

## Django Models Reference

### V1 Monster (`api/models/monster.py`)

```python
class Monster(models.Model):
    name = models.TextField()
    size = models.TextField()
    type = models.TextField()
    armor_class = models.IntegerField()
    hit_points = models.IntegerField()
    hit_dice = models.TextField()
    speed_json = models.TextField()  # JSON string
    actions_json = models.TextField()  # JSON string
    # ...
```

### V2 Creature (`api_v2/models/creature.py`)

```python
class Creature(models.Model):
    name = models.CharField(max_length=100)
    document = models.ForeignKey(Document)
    size = models.ForeignKey(Size)
    type = models.ForeignKey(CreatureType)
    walking_speed = models.IntegerField(null=True)
    languages = models.ManyToManyField(Language)
    damage_immunities = models.ManyToManyField(DamageType)
    # ...
```

---

## Approval Tests

The project uses the `approvaltests` library:

- Approved files: `api/tests/approved_files/*.approved.json`
- Pattern: GET endpoint → compare JSON response to approved file
- If test fails, review `.received.` file and approve changes

---

## Useful Scripts

| Script | Purpose |
|--------|---------|
| `scripts/data_test.py` | Validate JSON encoding, check for unicode escapes |
| `scripts/data_manipulation/v1_to_v2_data.py` | Main v1→v2 migration logic |
| `scripts/data_manipulation/spell.py` | Spell-specific parsing |

---

## Quick Reference

### Document IDs (V1) to Slugs (V2)

| V1 ID | V2 Slug | Title |
|-------|---------|-------|
| 32 | srd | SRD 5.1 |
| 1 | wotc-srd | WotC SRD |

*(Actual mappings may vary - check `Document.json` files)*

### Challenge Rating Conversion

| String | Decimal |
|--------|---------|
| "0" | "0.000" |
| "1/8" | "0.125" |
| "1/4" | "0.250" |
| "1/2" | "0.500" |
| "1" | "1.000" |
| "10" | "10.000" |

---

## Links

- **Repository:** https://github.com/open5e/open5e-api
- **Live API:** https://api.open5e.com
- **Frontend:** https://open5e.com
- **Discord:** https://discord.gg/9RNE2rY
