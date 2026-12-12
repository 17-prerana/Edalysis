# EDANinja

**Master your data.**  
*From raw data to meaningful insights.*

EDANinja is a production-quality, dark-first Exploratory Data Analysis (EDA) and automated CSV data cleaning platform built with **React + TypeScript + Tailwind CSS** on the frontend and **FastAPI + Pandas + SciPy + ReportLab** on the backend. It works completely offline/locally with zero external LLM or paid API dependencies.

---

## Features

- **Smart CSV Upload Engine**: Drag-and-drop or browse `.csv` files (up to 50 MB), automatic encoding detection (`UTF-8` & `chardet` fallbacks), delimiter sniffing, malformed file protection, and 100-row instant preview.
- **Try Sample Dataset**: Built-in `sales_data.csv`, `student_performance.csv`, and `employee_data.csv` with realistic data quality anomalies.
- **Comprehensive Data Profiling**: Dataset overview, memory footprint, completeness %, auto-detected column types (`numerical`, `categorical`, `boolean`, `datetime`), quartiles, IQR, skewness, kurtosis, cardinality, and quality flags.
- **Transparent Data Quality Score**: Indicative 0–100 score (`40% Completeness + 30% Uniqueness + 30% Validity`) that updates dynamically after every cleaning step.
- **Real Pandas Data Cleaning Engine**:
  - Missing values: drop rows, drop columns above threshold, impute with mean/median/mode/custom value.
  - Duplicates: detect, preview duplicate records, and remove exact duplicates.
  - Data type conversion: safe casting to `int`, `float`, `string`, `boolean`, or `datetime`.
  - Outliers: IQR (1.5x) & Z-score (>3) detection, preview, removal, and IQR capping.
  - Column cleaning: drop, rename, standardize headers to `snake_case`, trim whitespace, normalize text case, replace values.
  - Reversible history with **Undo** and live **Before vs. After** comparison.
- **Exploratory Data Analysis (EDA)**: Descriptive statistics, univariate histograms & KDE density curves, bivariate analysis (numerical-numerical, numerical-categorical, categorical-categorical), Pearson & Spearman correlation matrices, and outlier summaries.
- **Interactive Visualization Studio**: Histogram, Bar, Line, Scatter, Boxplot, Pie, Correlation Heatmap, Count Plot, and Area Chart with smart recommendations, compatibility guardrails, and PNG export.
- **Deterministic Automated Insights**: Identifies high missingness, duplicate rows, constant columns, inconsistent casing, class imbalance, skewness, outlier concentrations, and strong correlations (explicitly distinguishing correlation from causation).
- **Professional PDF & Data Exports**: One-click ReportLab PDF report with embedded Matplotlib/Seaborn charts, plus Cleaned CSV, Original CSV, and JSON analysis summary downloads.

---

## Screenshots

> Add screenshots of the Landing Page, Overview Dashboard, Data Cleaning Engine, Visualization Studio, and Generated PDF Report in `docs/screenshots/`.

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, React Router, Axios
- **Backend**: Python 3.9–3.12+, FastAPI, Pandas, NumPy, SciPy, Scikit-learn, Pydantic, Uvicorn, Chardet
- **Reporting**: ReportLab, Matplotlib, Seaborn
- **Testing**: Pytest + FastAPI TestClient (backend), Vitest + Testing Library (frontend)

---

## Architecture & Folder Structure

```text
EDANinja/
├── backend/
│   ├── app/
│   │   ├── api/routes.py             # FastAPI REST endpoints
│   │   ├── core/config.py            # Environment-driven settings
│   │   ├── core/logging.py           # Structured logging
│   │   ├── schemas/dataset.py        # Pydantic request/response models
│   │   ├── services/
│   │   │   ├── csv_loader.py         # Encoding/delimiter detection & safe CSV parsing
│   │   │   ├── storage.py            # Session-isolated temporary storage & undo stack
│   │   │   ├── profiler.py           # Dataset & column profiling + quality score
│   │   │   ├── cleaner.py            # Pandas data cleaning & preview engine
│   │   │   ├── eda.py                # Descriptive, univariate, bivariate, correlation, outliers
│   │   │   ├── insights.py           # Deterministic statistical insights engine
│   │   │   └── report_generator.py   # ReportLab + Matplotlib PDF report generator
│   │   ├── utils/json_utils.py       # JSON-safe scalar serialization
│   │   └── main.py                   # FastAPI app, CORS, error handling
│   ├── tests/test_edaninja.py        # Backend unit & end-to-end workflow tests
│   ├── pytest.ini
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/               # Logo, UploadPanel
│   │   ├── hooks/useDataset.tsx      # Global dataset & session state provider
│   │   ├── layouts/WorkspaceLayout.tsx
│   │   ├── pages/                    # Landing, Overview, Preview, Cleaning, EDA, Viz, Insights, Reports
│   │   ├── services/api.ts           # Typed Axios API client
│   │   ├── types/dataset.ts          # TypeScript interfaces
│   │   ├── test/                     # Vitest setup & tests
│   │   └── App.tsx
│   ├── package.json
│   └── vite.config.ts
├── sample_data/
│   ├── sales_data.csv
│   ├── student_performance.csv
│   └── employee_data.csv
├── Dockerfile
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## Installation & Local Development

### 1. Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Swagger API docs will be available at `http://localhost:8000/api/docs`.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## Environment Variables

See `backend/.env.example`:

- `APP_NAME`: Application display name (`EDANinja`)
- `APP_ENV`: `development` or `production`
- `MAX_UPLOAD_SIZE_MB`: Maximum CSV upload size in MB (default `50`)
- `SESSION_TTL_MINUTES`: Temporary dataset expiry in minutes (default `120`)
- `STORAGE_DIR`: Temporary directory for uploaded CSVs
- `ALLOWED_ORIGINS`: Comma-separated CORS origins
- `SAMPLE_DATA_DIR`: Path to sample CSV directory

---

## Testing

### Backend Tests
```bash
cd backend
.venv/bin/pytest -v
```

### Frontend Tests & Production Build
```bash
cd frontend
npm test
npm run build
```

---

## Docker Setup & Deployment

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API & Swagger: `http://localhost:8000/api/docs`

For production deployment, build the frontend (`npm run build`) and serve the static `frontend/dist` bundle behind Nginx/CDN while running the FastAPI backend via Uvicorn/Gunicorn with `APP_ENV=production` and restricted `ALLOWED_ORIGINS`.
