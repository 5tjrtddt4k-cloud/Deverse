
const API_URL_RAW = process.env.NEXT_PUBLIC_API_URL;

if (!API_URL_RAW) {
    throw new Error('NEXT_PUBLIC_API_URL is not defined in environment variables');
}

export const API_URL = API_URL_RAW;
