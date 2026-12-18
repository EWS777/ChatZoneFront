interface HubError {
  message?: string;
}

export function getHubErrorMessage(err: unknown): string {
  const hubError = err as HubError
  if (hubError && typeof hubError.message == 'string') {
    const prefix = "HubException: "
    const index = hubError.message.indexOf(prefix)
    return index !== -1 ? hubError.message.substring(index + prefix.length) : hubError.message.replace('Error: ', '')
  }
  return 'Unhandled exception. To repair'
}
