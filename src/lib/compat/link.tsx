import { forwardRef, type AnchorHTMLAttributes } from 'react';
import { useRouter } from '@tanstack/react-router';
type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean };
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch, scroll, replace, onClick, ...props }, ref) {
 const router=useRouter();
 return <a {...props} ref={ref} href={href} onClick={(event)=>{onClick?.(event);if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target || !href.startsWith('/') || href.startsWith('//'))return;event.preventDefault();void router.navigate({href,replace:replace??false,resetScroll:scroll??true});}} />;
});
export default Link;
