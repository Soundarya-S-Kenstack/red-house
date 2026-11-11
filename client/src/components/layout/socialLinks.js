import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  WhatsAppIcon,
  YouTubeIcon,
} from "./SocialIcons";

/**
 * Ordered for the footer row. `key` indexes into `site.socials`, so a network
 * without a configured URL is simply skipped; `label` doubles as the
 * accessible name and `hover` is the network's own brand colour.
 *
 * Kept separate from SocialIcons.jsx so that file exports only components
 * (react-refresh/only-export-components).
 */
export const socialLinks = [
  { key: "facebook", label: "Facebook", Icon: FacebookIcon, hover: "hover:bg-[#1877F2]" },
  { key: "instagram", label: "Instagram", Icon: InstagramIcon, hover: "hover:bg-[#E4405F]" },
  { key: "youtube", label: "YouTube", Icon: YouTubeIcon, hover: "hover:bg-[#FF0000]" },
  { key: "linkedin", label: "LinkedIn", Icon: LinkedInIcon, hover: "hover:bg-[#0A66C2]" },
  { key: "whatsapp", label: "WhatsApp", Icon: WhatsAppIcon, hover: "hover:bg-[#25D366]" },
];
