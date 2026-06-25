import { ChatHistoryMessage } from '../types';

export class ChatRequestDto {
  message!: string;
  history?: ChatHistoryMessage[];
}
