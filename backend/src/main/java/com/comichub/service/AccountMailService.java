package com.comichub.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountMailService {

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String host;
    private final String from;
    private final String frontendUrl;

    public AccountMailService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String host,
            @Value("${app.mail.from:no-reply@comichub.local}") String from,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.mailSenderProvider = mailSenderProvider;
        this.host = host;
        this.from = from;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    public void sendVerification(String email, String token) {
        send(email, "Xác minh email ComicHub",
                "Chào bạn,\n\n"
                        + "Vui lòng xác minh email để kích hoạt tài khoản ComicHub:\n"
                        + frontendUrl + "/verify-email?token=" + token
                        + "\n\nLiên kết có hiệu lực trong 24 giờ.");
    }

    public void sendPasswordReset(String email, String token) {
        send(email, "Đặt lại mật khẩu ComicHub",
                "Chào bạn,\n\n"
                        + "Để đặt lại mật khẩu ComicHub, mở liên kết:\n"
                        + frontendUrl + "/reset-password?token=" + token
                        + "\n\nLiên kết có hiệu lực trong 30 phút. Nếu bạn không yêu cầu, "
                        + "hãy bỏ qua email này.");
    }

    public void sendPasswordChanged(String email) {
        send(email, "Mật khẩu ComicHub đã được thay đổi",
                "Mật khẩu tài khoản ComicHub vừa được thay đổi. "
                        + "Nếu bạn không thực hiện thao tác này, hãy liên hệ quản trị viên.");
    }

    public void sendEmailChanged(String email) {
        send(email, "Email ComicHub đã được thay đổi",
                "Địa chỉ email tài khoản ComicHub vừa được cập nhật. "
                        + "Nếu bạn không thực hiện thao tác này, hãy liên hệ quản trị viên.");
    }

    private void send(String recipient, String subject, String body) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (host.isBlank() || mailSender == null) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Dịch vụ email chưa được cấu hình. Hãy cấu hình SMTP trong backend.");
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
    }
}
