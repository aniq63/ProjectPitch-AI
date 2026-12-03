from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv




# llm = ChatGroq(
#     model_name="openai/gpt-oss-20b",
#     temperature=0.2,
# )

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    temperature=0,
    max_retries=3
)