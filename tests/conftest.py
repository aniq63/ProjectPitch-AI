import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# The route imports the LangGraph pipeline at module load, which instantiates the
# Google LLM client. A placeholder key is enough for tests that mock the workflow.
os.environ.setdefault("GOOGLE_API_KEY", "test-key")
