from google import genai
from google.genai import types

from src.gemini.scheme import ChatMessage, StructureWordsRequest
from src.gemini.prompts import QOLQANAT_ASSISTANT_SYSTEM_PROMPT, NLP_SMOOTHING_SYSTEM_INSTRUCTION

class GeminiService:
    def __init__(self, client: genai.Client, model: str):
        self._client = client
        self._model = model

    async def chat_about_project(
        self,
        message: str,
        history: list[ChatMessage] | None = None,
    ) -> str:
        contents: list[types.Content] = []

        if history:
            for item in history:
                contents.append(
                    types.Content(
                        role=item.role,
                        parts=[types.Part.from_text(text=item.content)],
                    )
                )

        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=message)],
            )
        )

        response = await self._client.aio.models.generate_content(
            model=self._model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=QOLQANAT_ASSISTANT_SYSTEM_PROMPT,
                temperature=0.4,
                max_output_tokens=1000,
            ),
        )

        return response.text.strip() if response.text else "Извините, не удалось сформировать ответ."

    async def structure_sentence_from_word(self, words: StructureWordsRequest) -> str:

        contents = f"Слова: {words.words}. Язык: {words.language}"
        
        response = await self._client.aio.models.generate_content(
            model=self._model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=NLP_SMOOTHING_SYSTEM_INSTRUCTION,
                temperature=0.1,
            )
        )

        return response.text.strip() if response.text else "Извините, не удалось сформировать ответ."