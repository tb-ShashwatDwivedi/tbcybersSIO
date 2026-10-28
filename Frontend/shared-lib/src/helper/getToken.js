export const getToken = () => {
    try {
        return (
            sessionStorage.getItem('access_token')
            || localStorage.getItem('access_token')
        );
    } catch (_) {
        return null;
    }
};