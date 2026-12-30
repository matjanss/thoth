// Changing a summary by asking: "shorter", "more formal", "in Dutch". The model gets the summary and what the user wants,
// and only if the user says so the transcript too, because that takes long to read.
import { languageOf } from './ask.js';
import { t } from './i18n.js';
import { briefly } from './summary.js';

export const IDEAS = [t('Shorter'), t('More formal'), t('In simple words'), t('In Dutch'), t('In English')];

const LANGUAGE = /(?<!\p{L})(dutch|nederlands|english|engels|german|duits|deutsch|french|frans|français|spanish|spaans|español|italian|italiaans|italiano|niederländisch|englisch|französisch|spanisch|néerlandais|anglais|allemand|espagnol|italien|neerlandés|holandés|inglés|alemán|olandese|inglese|tedesco|francese|spagnolo|übersetz|tradu|translate|vertaal|language|taal)/iu;

export function changeRequest(transcript, wish, withTranscript) {
  const { text } = transcript.summary;
  const language = languageOf(text);
  return [
    '# Instructions',
    '',
    'Below is the summary of a meeting. The user wants it changed. Write the whole summary again with that change.',
    '',
    '- Change only what the user asks for. Everything else stays as it is: the headings, lists and tables, their order, the names, the numbers and the times such as [12:34].',
    '- If the user wants it shorter, leave out what matters least and join sentences. Keep every decision and action item, with its owner, its deadline and its time such as [12:34].',
    '- Never put something into the summary that is in neither the summary nor the transcript.',
    ...(LANGUAGE.test(wish) ? ['- If the user asks for another language, translate everything, also the headings and the tables. Names stay as they are.'] : /language of/.test(language) ? ['- Keep the language of the summary.'] : [`- Write in ${language}, the language of the summary, whatever language the user asks in.`]),
    '- Give only the summary itself, without a sentence before or after it.',
    '',
    ...(withTranscript ? [briefly(transcript, true), '# End of transcript', ''] : []),
    '# Text to change',
    '',
    text,
    '',
    '# End of text',
    '',
    '# What the user wants',
    '',
    wish.trim(),
    '',
  ].join('\n');
}

// Models like to put a frame around a text, or to repeat its title.
export const cleanChange = (text) => text.trim().replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1').replace(/^#\s+(text to change|summary|samenvatting)\s*\n+(?=#)/i, '').replace(/\n+#\s+End of text\s*$/i, '').trim();
