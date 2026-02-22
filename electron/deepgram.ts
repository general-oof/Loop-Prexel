import { createClient } from '@deepgram/sdk';

let deepgramClient: ReturnType<typeof createClient> | null = null;

function getClient() {
    if (!deepgramClient) {
        const apiKey = process.env.DEEPGRAM_API_KEY;
        if (!apiKey || apiKey === 'your_deepgram_api_key_here') {
            throw new Error(
                '[Loop] DEEPGRAM_API_KEY not set. Please add your API key to the .env file.'
            );
        }
        deepgramClient = createClient(apiKey);
    }
    return deepgramClient;
}

export async function transcribeAudio(audioBuffer: Buffer): Promise<string> {
    try {
        const client = getClient();

        const { result, error } = await client.listen.prerecorded.transcribeFile(
            audioBuffer,
            {
                model: 'nova-3',
                smart_format: true,
                language: 'en',
            }
        );

        if (error) {
            console.error('[Loop] Deepgram transcription error:', error);
            return '';
        }

        const transcript =
            result?.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';

        console.log(`[Loop] Transcription: "${transcript}"`);
        return transcript;
    } catch (error) {
        console.error('[Loop] Failed to transcribe audio:', error);
        return '';
    }
}
