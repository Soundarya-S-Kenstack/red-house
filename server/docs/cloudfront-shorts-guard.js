// CloudFront Function (viewer request): shorts play only in a video player on
// the Red House site. Requests without these headers (older iPhones) must pass.
var SITES = ['redhouse.co.in', 'www.redhouse.co.in'];

function handler(event) {
  var request = event.request;
  if (!/\.mp4$/.test(request.uri)) return request;

  var dest = request.headers['sec-fetch-dest'];
  var referer = request.headers.referer;
  var site = referer && referer.value.split('/')[2];
  if ((dest && dest.value !== 'video') || (site && SITES.indexOf(site) === -1)) {
    return { statusCode: 403, statusDescription: 'Forbidden' };
  }
  return request;
}
