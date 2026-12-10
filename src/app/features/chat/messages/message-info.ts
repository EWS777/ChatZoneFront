export interface MessageInfo {
  idSender: number
  message: string
  createdAt: Date
  senderUsername?: string | null // group chats only
}
