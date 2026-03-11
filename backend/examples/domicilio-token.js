import axios from "axios";

export async function getDjeToken() {
  const { data } = await axios.post(
    process.env.CNJ_SSO_TOKEN_URL,
    new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.DJE_CLIENT_ID,
      client_secret: process.env.DJE_CLIENT_SECRET,
    }),
    { timeout: 20_000 },
  );
  return data.access_token;
}
