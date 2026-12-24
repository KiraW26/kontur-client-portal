FROM python:3.14-slim

WORKDIR /app
COPY server.py .
COPY web/ ./web/

EXPOSE 8775
CMD ["python", "-u", "server.py", "--bind", "0.0.0.0"]
