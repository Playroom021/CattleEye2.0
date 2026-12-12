// Turns an API error into one readable sentence.
export function errorMessage(err) {
  if (err?.details?.length) return err.details.map((d) => d.message).join(". ");
  if (err instanceof TypeError) return "Cannot reach the server. Please check your connection and try again.";
  return err?.message || "Something went wrong";
}
