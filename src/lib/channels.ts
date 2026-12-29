/** Distribution channels of an app, shared by its buttons and its privacy page. */
interface ChannelData {
  playStoreUrl?: string;
  downloadUrl?: string;
  status: string;
}

/** Google Play only counts once the app is no longer "coming soon". */
export function activeChannels({ playStoreUrl, downloadUrl, status }: ChannelData) {
  return {
    play: Boolean(playStoreUrl) && status !== 'coming-soon',
    download: Boolean(downloadUrl),
  };
}
