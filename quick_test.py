from pydantic import BaseModel
from langchain_groq import ChatGroq
from dotenv import load_dotenv

load_dotenv()


class Person(BaseModel):
    name: str
    age: int

llm = ChatGroq(
    model="llama-3.3-70b-versatile",
    temperature=0
)

structured = llm.with_structured_output(Person)

print(
    structured.invoke(
        "John is 25 years old"
    )
)