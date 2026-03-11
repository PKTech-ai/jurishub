import axios from "axios";

export async function openrouterChat(model, messages) {
  const { data } = await axios.post(
    "https://openrouter.ai/api/v1/chat/completions",
    { model, messages, temperature: 0.2 },
    {
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
      timeout: 60_000,
    },
  );
  return data;
}
